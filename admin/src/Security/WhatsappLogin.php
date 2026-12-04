<?php

namespace MeuMouse\Flexify_Dashboard\Security;

use MeuMouse\Flexify_Dashboard\Options\Settings;
use MeuMouse\Joinotify\Otp_Login\Channel_Manager;
use MeuMouse\Joinotify\Otp_Login\Otp_Code;
use WP_Error;
use WP_User;

defined('ABSPATH') || exit;

/**
 * Class WhatsappLogin
 *
 * Passwordless sign in to the admin with a code sent to the user's WhatsApp through Joinotify.
 *
 * Joinotify owns the delivery (OTP channel, sender, approved AUTHENTICATION template) and the code
 * itself (`Otp_Code`: generation, expiry, attempts). This class owns the rest: finding the account
 * by its number, who may use a code instead of a password, the rate limits and the sign in. No
 * Joinotify class is touched before `is_ready()` says the plugin is there.
 *
 * The number is kept in `joinotify_user_phone`, the user meta Joinotify's own workflows read, and an
 * account is also found by the numbers WooCommerce (`billing_phone`) and Account Genius
 * (`user_phone`) keep. A number shared by several accounts signs none of them in.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Security
 * @author MeuMouse.com
 */
class WhatsappLogin {

	/**
	 * User meta of the number, shared with Joinotify.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	public const META = 'joinotify_user_phone';

	/**
	 * Seconds before another code can be sent to the same number.
	 *
	 * @since 2.1.0
	 * @var int
	 */
	public const RESEND_AFTER = 60;


	/**
	 * Whether the site turned the feature on. It only exists on the plugin's own login screen.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	public static function is_enabled(): bool {
		return Settings::is_enabled( 'style_login' ) && Settings::is_enabled( 'enable_whatsapp_login' );
	}


	/**
	 * Whether codes can be sent: Joinotify is active and its OTP delivery channel is configured.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	public static function is_ready(): bool {
		return class_exists( Otp_Code::class ) && class_exists( Channel_Manager::class ) && Channel_Manager::is_available();
	}


	/**
	 * What the login screen needs to offer the code form; null while it cannot be offered.
	 *
	 * @since 2.1.0
	 * @return array|null
	 */
	public static function login_config(): ?array {
		if ( ! self::is_enabled() || ! self::is_ready() ) {
			return null;
		}

		return array(
			'requestUrl' => esc_url_raw( rest_url( 'flexify-dashboard/v1/login/whatsapp/request-code' ) ),
			'verifyUrl' => esc_url_raw( rest_url( 'flexify-dashboard/v1/login/whatsapp/verify-code' ) ),
			'defaultCountry' => self::default_country(),
			'codeLength' => self::code_length(),
		);
	}


	/**
	 * Length of the codes Joinotify sends.
	 *
	 * @since 2.1.0
	 * @return int
	 */
	public static function code_length(): int {
		return class_exists( Otp_Code::class ) ? max( 4, (int) ( new Otp_Code() )->otp_length ) : 6;
	}


	/**
	 * Seconds between two codes to the same number.
	 *
	 * @since 2.1.0
	 * @return int
	 */
	public static function resend_after(): int {
		/**
		 * Filter the wait between two codes sent to the same number.
		 *
		 * @since 2.1.0
		 * @param int $seconds Seconds (default 60).
		 */
		return max( 10, (int) apply_filters( 'flexify_dashboard_whatsapp_login_resend_after', self::RESEND_AFTER ) );
	}


	/**
	 * Send a sign in code to the account that owns a number.
	 *
	 * @since 2.1.0
	 * @param string $phone International number (`+5511961234567`; formatting is ignored).
	 * @return array|WP_Error `{ phone, expires_in, resend_in, code_length }` (masked number); 422 when
	 *                        the number cannot sign in, 429 while waiting, 503 when Joinotify can't deliver.
	 */
	public static function request_code( string $phone ) {
		if ( ! self::is_enabled() || ! self::is_ready() ) {
			return self::unavailable();
		}

		$phone = self::normalize( $phone );

		if ( '' === $phone ) {
			return self::refused_phone( __( 'Enter a valid WhatsApp number.', 'flexify-dashboard' ) );
		}

		// Counted before the account is looked up, so guessing numbers costs the same as asking for codes.
		if ( ! RateLimiter::hit( 'whatsapp_code_client', 10, HOUR_IN_SECONDS ) || ! RateLimiter::hit_subject( 'whatsapp_code_phone', $phone, 5, HOUR_IN_SECONDS ) ) {
			return self::rate_limited();
		}

		$user = self::find_user( $phone );

		if ( is_wp_error( $user ) ) {
			return $user;
		}

		// One code per number at a time; the screen shows the same countdown.
		if ( ! RateLimiter::hit_subject( 'whatsapp_code_resend', $phone, 1, self::resend_after() ) ) {
			return new WP_Error(
				'flexify_dashboard_rate_limited',
				__( 'We just sent you a code. Please wait a moment before asking for another one.', 'flexify-dashboard' ),
				array( 'status' => 429, 'retry_after' => RateLimiter::retry_after() )
			);
		}

		$otp = new Otp_Code();
		$sent = $otp->generate_and_send_otp( $phone, $user );

		if ( true !== $sent ) {
			// The reason stays in the server log: it may name the sender or the template.
			error_log( 'Flexify Dashboard: WhatsApp sign in code not delivered. ' . ( is_wp_error( $sent ) ? $sent->get_error_code() . ': ' . $sent->get_error_message() : 'unknown' ) ); // phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log

			return new WP_Error(
				'flexify_dashboard_whatsapp_failed',
				__( 'We could not send the code to your WhatsApp right now. Please try again or sign in with your password.', 'flexify-dashboard' ),
				array( 'status' => 503 )
			);
		}

		return array(
			'phone' => self::mask( $phone ),
			'expires_in' => max( 60, (int) $otp->otp_expiry_time ),
			'resend_in' => self::resend_after(),
			'code_length' => (int) $otp->otp_length,
		);
	}


	/**
	 * Check a code and sign the account that owns the number in. A right code works once: Joinotify
	 * drops it, and drops it too after too many wrong ones.
	 *
	 * @since 2.1.0
	 * @param string $phone International number.
	 * @param string $code Code received on WhatsApp.
	 * @param bool   $remember Keep the session.
	 * @return WP_User|WP_Error The user signed in; 422 on a wrong or expired code, 429 after too many tries.
	 */
	public static function verify_code( string $phone, string $code, bool $remember ) {
		if ( ! self::is_enabled() || ! self::is_ready() ) {
			return self::unavailable();
		}

		$phone = self::normalize( $phone );

		if ( '' === $phone ) {
			return self::refused_phone( __( 'Enter a valid WhatsApp number.', 'flexify-dashboard' ) );
		}

		if ( ! RateLimiter::hit_subject( 'whatsapp_verify_phone', $phone, 10, 15 * MINUTE_IN_SECONDS ) ) {
			return self::rate_limited();
		}

		$user = self::find_user( $phone );

		if ( is_wp_error( $user ) ) {
			return $user;
		}

		$code = (string) preg_replace( '/\D+/', '', $code );

		if ( '' === $code || ! ( new Otp_Code() )->validate_otp( $phone, $code ) ) {
			$message = __( 'This code is wrong or has expired. Check the message or ask for a new code.', 'flexify-dashboard' );

			return new WP_Error( 'flexify_dashboard_validation_failed', $message, array( 'status' => 422, 'fields' => array( 'code' => $message ) ) );
		}

		wp_set_current_user( $user->ID );
		wp_set_auth_cookie( $user->ID, $remember, is_ssl() );

		// Core's hook, fired because this flow stands in for wp_signon(): the activity log listens to it.
		do_action( 'wp_login', $user->user_login, $user ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound

		/**
		 * Fires after a user signed in to the admin with a WhatsApp code.
		 *
		 * @since 2.1.0
		 * @param WP_User $user  The user.
		 * @param string  $phone The international number the code went to.
		 */
		do_action( 'flexify_dashboard_whatsapp_login_signed_in', $user, $phone );

		return $user;
	}


	/**
	 * Whether an account may sign in with a code instead of its password.
	 *
	 * The admin is for who can at least write (`edit_posts`), as the password form already requires.
	 * Accounts that manage the site keep their password, and any second factor, unless the site says
	 * otherwise in the settings.
	 *
	 * @since 2.1.0
	 * @param WP_User $user The account.
	 * @return bool
	 */
	public static function may_sign_in( WP_User $user ): bool {
		$allowed = user_can( $user, 'edit_posts' ) && ( Settings::is_enabled( 'whatsapp_login_allow_admins' ) || ! user_can( $user, 'manage_options' ) );

		/**
		 * Filter whether an account may sign in to the admin with a WhatsApp code.
		 *
		 * @since 2.1.0
		 * @param bool    $allowed Whether the account may use it.
		 * @param WP_User $user    The account.
		 */
		return (bool) apply_filters( 'flexify_dashboard_whatsapp_login_allow_user', $allowed, $user );
	}


	/**
	 * The number of a user, as the profile shows it.
	 *
	 * @since 2.1.0
	 * @param int $user_id User.
	 * @return string `+` and digits; empty when none.
	 */
	public static function get_number( int $user_id ): string {
		return self::international( (string) get_user_meta( $user_id, self::META, true ) );
	}


	/**
	 * Save the number of a user. One account per number: two accounts with the same one could
	 * neither sign in with it.
	 *
	 * @since 2.1.0
	 * @param int    $user_id User.
	 * @param string $phone International number; empty removes it.
	 * @return string|WP_Error The number saved; 422 when it is not a number or another account has it.
	 */
	public static function set_number( int $user_id, string $phone ) {
		if ( '' === trim( $phone ) ) {
			delete_user_meta( $user_id, self::META );

			return '';
		}

		$phone = self::normalize( $phone );

		if ( '' === $phone ) {
			return self::refused_phone( __( 'Enter a valid WhatsApp number.', 'flexify-dashboard' ) );
		}

		if ( array_diff( self::matching_users( $phone ), array( $user_id ) ) ) {
			return self::refused_phone( __( 'Another account already uses this number.', 'flexify-dashboard' ) );
		}

		update_user_meta( $user_id, self::META, $phone );

		return $phone;
	}


	/**
	 * `+` followed by the digits of an international number; empty when it can't be one (E.164: 8 to
	 * 15 digits).
	 *
	 * @since 2.1.0
	 * @param string $phone Number as typed.
	 * @return string
	 */
	public static function normalize( string $phone ): string {
		$digits = (string) preg_replace( '/\D+/', '', $phone );
		$length = strlen( $digits );

		return $length >= 8 && $length <= 15 ? '+' . $digits : '';
	}


	/**
	 * A stored number in international form. One saved without its calling code (a checkout phone
	 * like "(11) 96123-4567") is read as a number of the site's country, and of no other: matching it
	 * against any calling code would let the same digits in another country sign the account in.
	 *
	 * @since 2.1.0
	 * @param string $stored Stored value, formatted any way.
	 * @return string `+` and digits; empty when it can't be a number.
	 */
	public static function international( string $stored ): string {
		$stored = trim( $stored );
		$digits = (string) preg_replace( '/\D+/', '', $stored );

		if ( '' === $digits ) {
			return '';
		}

		if ( str_starts_with( $stored, '+' ) || str_starts_with( $digits, '00' ) ) {
			return self::normalize( ltrim( $digits, '0' ) );
		}

		$dial = self::calling_code( self::default_country() );

		// Already with the calling code in front (and a full national number after it).
		if ( '' === $dial || ( str_starts_with( $digits, $dial ) && strlen( $digits ) - strlen( $dial ) >= 10 ) ) {
			return self::normalize( $digits );
		}

		return self::normalize( $dial . ltrim( $digits, '0' ) );
	}


	/**
	 * The site's country (ISO code), shown first in the number field: the store's when there is one,
	 * the region of the site language otherwise.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	public static function default_country(): string {
		if ( function_exists( 'WC' ) && WC()->countries ) {
			return (string) WC()->countries->get_base_country();
		}

		return preg_match( '/^[a-z]{2,3}_([A-Z]{2})/', (string) get_locale(), $match ) ? $match[1] : '';
	}


	/**
	 * Number with the middle digits hidden, to tell the user where the code went.
	 *
	 * @since 2.1.0
	 * @param string $phone Normalized number.
	 * @return string
	 */
	public static function mask( string $phone ): string {
		$digits = ltrim( $phone, '+' );

		return '+' . substr( $digits, 0, 4 ) . str_repeat( '•', max( 2, strlen( $digits ) - 6 ) ) . substr( $digits, -2 );
	}


	/**
	 * The one account a number signs in.
	 *
	 * Every refusal reads the same — no account, several accounts, an account that may not use a
	 * code — so the answer does not tell whose number it is.
	 *
	 * @since 2.1.0
	 * @param string $phone Normalized number.
	 * @return WP_User|WP_Error
	 */
	private static function find_user( string $phone ) {
		$matches = self::matching_users( $phone );
		$user = 1 === count( $matches ) ? get_user_by( 'id', $matches[0] ) : false;

		if ( ! $user instanceof WP_User || ! self::may_sign_in( $user ) ) {
			return self::refused_phone( __( 'This number cannot be used to sign in. Check it or sign in with your password.', 'flexify-dashboard' ) );
		}

		return $user;
	}


	/**
	 * Ids of the accounts whose stored number is this one.
	 *
	 * @since 2.1.0
	 * @param string $phone Normalized number.
	 * @return int[]
	 */
	private static function matching_users( string $phone ): array {
		global $wpdb;

		$keys = self::meta_keys();

		// Candidates share the last four digits (rarely split by formatting); the comparison is below.
		$placeholders = implode( ', ', array_fill( 0, count( $keys ), '%s' ) );
		$like = '%' . $wpdb->esc_like( substr( $phone, -4 ) );

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- a lookup by meta value across several keys has no API; $placeholders is a list of %s, every value is bound.
		$rows = $wpdb->get_results( $wpdb->prepare( "SELECT user_id, meta_value FROM {$wpdb->usermeta} WHERE meta_key IN ( {$placeholders} ) AND meta_value LIKE %s", array_merge( $keys, array( $like ) ) ) );

		$matches = array();

		foreach ( (array) $rows as $row ) {
			if ( self::international( (string) $row->meta_value ) === $phone ) {
				$matches[ (int) $row->user_id ] = true;
			}
		}

		return array_keys( $matches );
	}


	/**
	 * User meta keys an account is found by: ours and Joinotify's, the billing phone and Account
	 * Genius's.
	 *
	 * @since 2.1.0
	 * @return string[]
	 */
	private static function meta_keys(): array {
		/**
		 * Filter the user meta keys that hold a user's WhatsApp number.
		 *
		 * @since 2.1.0
		 * @param string[] $keys Meta keys.
		 */
		$keys = (array) apply_filters( 'flexify_dashboard_whatsapp_login_phone_meta_keys', array( self::META, 'billing_phone', 'user_phone' ) );
		$keys = array_values( array_unique( array_filter( array_map( 'strval', $keys ) ) ) );

		return $keys ? $keys : array( self::META );
	}


	/**
	 * Calling code of a country, digits only, from WooCommerce's list. Without WooCommerce there is
	 * no list, and a number stored without its calling code is taken as it is.
	 *
	 * @since 2.1.0
	 * @param string $country ISO code.
	 * @return string
	 */
	private static function calling_code( string $country ): string {
		if ( '' === $country || ! function_exists( 'WC' ) || ! WC()->countries ) {
			return '';
		}

		$dial = WC()->countries->get_country_calling_code( $country );

		return (string) preg_replace( '/\D+/', '', (string) ( is_array( $dial ) ? reset( $dial ) : $dial ) );
	}


	/**
	 * 503: the feature is off, or Joinotify is inactive or can't deliver codes.
	 *
	 * @since 2.1.0
	 * @return WP_Error
	 */
	private static function unavailable(): WP_Error {
		return new WP_Error( 'flexify_dashboard_whatsapp_unavailable', __( 'Signing in with WhatsApp is not available right now. Please sign in with your password.', 'flexify-dashboard' ), array( 'status' => 503 ) );
	}


	/**
	 * 422 on the number.
	 *
	 * @since 2.1.0
	 * @param string $message What is wrong with it.
	 * @return WP_Error
	 */
	private static function refused_phone( string $message ): WP_Error {
		return new WP_Error( 'flexify_dashboard_validation_failed', $message, array( 'status' => 422, 'fields' => array( 'phone' => $message ) ) );
	}


	/**
	 * 429 for a client or a number.
	 *
	 * @since 2.1.0
	 * @return WP_Error
	 */
	private static function rate_limited(): WP_Error {
		return new WP_Error( 'flexify_dashboard_rate_limited', __( 'Too many attempts. Please wait a moment and try again.', 'flexify-dashboard' ), array( 'status' => 429, 'retry_after' => RateLimiter::retry_after() ) );
	}
}
