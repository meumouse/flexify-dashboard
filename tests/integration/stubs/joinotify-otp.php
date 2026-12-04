<?php
/**
 * Stand-in for the two Joinotify classes the WhatsApp sign in uses, for sites where Joinotify is not
 * installed: the integration test and the end-to-end fixtures load it, nothing else does.
 *
 * No message leaves the site. The code "sent" to a number is kept in an option, which only somebody
 * with WP-CLI on the server can read (`Otp_Code::sent_code()`).
 */

namespace MeuMouse\Joinotify\Otp_Login;

defined( 'ABSPATH' ) || exit;

if ( ! class_exists( __NAMESPACE__ . '\Channel_Manager' ) ) {
	class Channel_Manager {

		/**
		 * Whether the delivery channel is configured.
		 *
		 * @return bool
		 */
		public static function is_available() {
			return (bool) apply_filters( 'flexify_dashboard_test_otp_available', true );
		}
	}
}

if ( ! class_exists( __NAMESPACE__ . '\Otp_Code' ) ) {
	class Otp_Code {

		const OPTION_PREFIX = 'flexify_test_otp_';

		public $otp_length = 6;

		public $otp_expiry_time = 300;

		/**
		 * Keep a new code for a number, as Joinotify would send it.
		 *
		 * @param string        $phone Normalized number.
		 * @param \WP_User|null $user Account it belongs to.
		 * @return bool|\WP_Error
		 */
		public function generate_and_send_otp( $phone, $user = null ) {
			$delivery = apply_filters( 'flexify_dashboard_test_otp_delivery', true );

			if ( true !== $delivery ) {
				return $delivery;
			}

			update_option( self::OPTION_PREFIX . md5( $phone ), str_pad( (string) random_int( 0, 999999 ), 6, '0', STR_PAD_LEFT ), false );

			return true;
		}

		/**
		 * Check a code; a right one works once.
		 *
		 * @param string $phone Normalized number.
		 * @param string $code Submitted code.
		 * @return bool
		 */
		public function validate_otp( $phone, $code ) {
			$stored = (string) get_option( self::OPTION_PREFIX . md5( $phone ), '' );

			if ( '' === $stored || ! hash_equals( $stored, (string) $code ) ) {
				return false;
			}

			delete_option( self::OPTION_PREFIX . md5( $phone ) );

			return true;
		}

		/**
		 * The code waiting for a number; empty when none.
		 *
		 * @param string $phone Normalized number.
		 * @return string
		 */
		public static function sent_code( $phone ) {
			return (string) get_option( self::OPTION_PREFIX . md5( $phone ), '' );
		}
	}
}
