<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use MeuMouse\Flexify_Dashboard\Distribution\Mds;
use MeuMouse\Flexify_Dashboard\Options\Settings;
use MeuMouse\MDS\SDK\Api\ApiException;
use MeuMouse\MDS\SDK\License\LicenseStatus;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

defined('ABSPATH') || exit;

/**
 * REST routes of the licence of Flexify Dashboard, answered by the MDS SDK (`Distribution\Mds`).
 *
 * Every route answers with the same state (see `state()`), so the settings screen draws whatever came
 * back without a second request. The key is never sent back whole: only its last characters.
 *
 * @since 2.0.0
 * @version 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class LicenseManager {

	/**
	 * REST namespace.
	 *
	 * @since 2.0.0
	 * @var string
	 */
	private const REST_NAMESPACE = 'flexify-dashboard/v1';


	/**
	 * Register hooks.
	 *
	 * @since 2.0.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'rest_api_init', array( __CLASS__, 'register_routes' ) );
	}


	/**
	 * Register REST routes.
	 *
	 * @since 2.0.0
	 * @version 2.1.0
	 * @return void
	 */
	public static function register_routes() {
		$permission = function( $request ) {
			return RestPermissionChecker::check_permissions( $request, 'manage_options' );
		};

		register_rest_route(
			self::REST_NAMESPACE,
			'/license/status',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'get_license_status' ),
				'permission_callback' => $permission,
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/license/activate',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'activate_license' ),
				'permission_callback' => $permission,
				'args'                => array(
					'license_key' => array(
						'type'              => 'string',
						'required'          => true,
						'sanitize_callback' => 'sanitize_text_field',
					),
				),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/license/validate',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'validate_license' ),
				'permission_callback' => $permission,
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/license/deactivate',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'deactivate_license' ),
				'permission_callback' => $permission,
			)
		);
	}


	/**
	 * The licence as it was last checked. No request to MDS: the SDK's daily heartbeat keeps it fresh.
	 *
	 * @since 2.0.0
	 * @version 2.1.0
	 * @return WP_REST_Response|WP_Error
	 */
	public static function get_license_status() {
		$integration = Mds::integration();

		if ( ! $integration ) {
			return new WP_REST_Response( self::state( null ), 200 );
		}

		return new WP_REST_Response( self::state( $integration->license()->status() ), 200 );
	}


	/**
	 * Activate a key on this site.
	 *
	 * @since 2.0.0
	 * @version 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function activate_license( WP_REST_Request $request ) {
		$integration = Mds::integration();

		if ( ! $integration ) {
			return self::unavailable();
		}

		$key = trim( (string) $request->get_param( 'license_key' ) );

		if ( '' === $key ) {
			return new WP_Error( 'flexify_dashboard_licence_key_missing', __( 'Enter a licence key.', 'flexify-dashboard' ), array( 'status' => 400 ) );
		}

		try {
			$status = $integration->license()->activate( $key );
		} catch ( ApiException $e ) {
			return self::transient_failure( $e );
		}

		if ( ! $status->is_valid() ) {
			$message = $status->message() ? $status->message() : __( 'This licence key could not be activated.', 'flexify-dashboard' );

			return new WP_Error( 'flexify_dashboard_licence_invalid', $message, array( 'status' => 400, 'licence' => self::state( $status ) ) );
		}

		// The key now lives with MDS; the one the 2.0 client kept in the settings is no longer needed.
		self::forget_previous_key();

		return new WP_REST_Response( self::state( $status ), 200 );
	}


	/**
	 * Ask MDS about the stored key now, instead of waiting for the heartbeat.
	 *
	 * @since 2.0.0
	 * @version 2.1.0
	 * @return WP_REST_Response|WP_Error
	 */
	public static function validate_license() {
		$integration = Mds::integration();

		if ( ! $integration ) {
			return self::unavailable();
		}

		try {
			$status = $integration->license()->validate();
		} catch ( ApiException $e ) {
			return self::transient_failure( $e );
		}

		return new WP_REST_Response( self::state( $status ), 200 );
	}


	/**
	 * Release this site's activation and forget the key. A failure on MDS's side still clears the key
	 * here, so another one can be entered.
	 *
	 * @since 2.0.0
	 * @version 2.1.0
	 * @return WP_REST_Response|WP_Error
	 */
	public static function deactivate_license() {
		$integration = Mds::integration();

		if ( ! $integration ) {
			return self::unavailable();
		}

		$integration->license()->deactivate();

		return new WP_REST_Response( self::state( $integration->license()->status() ), 200 );
	}


	/**
	 * What the routes answer about the licence.
	 *
	 * - `available`: whether MDS is running on this site (the SDK is there, with its keys and sodium);
	 * - `active` and `status` (`active`, `inactive`, `expired`, `invalid`, `unknown`, `not_required`);
	 * - `license_key`: the last four characters of the stored key, masked, or empty;
	 * - `previous_key`: the key the 2.0 licence client kept, offered to be activated on MDS;
	 * - `plan`, `expires_at`, `renew_url`, `updates_allowed`, `message`, `checked_at`.
	 *
	 * @since 2.1.0
	 * @param LicenseStatus|null $status The licence state, or null when MDS is not running.
	 * @return array
	 */
	public static function state( $status ) {
		$integration = Mds::integration();
		$key = $integration ? (string) $integration->license()->get_key() : '';
		$previous = '' === $key ? trim( (string) Settings::get_setting( 'license_key', '' ) ) : '';

		if ( ! $status instanceof LicenseStatus ) {
			return array(
				'available'       => false,
				'active'          => false,
				'status'          => 'unknown',
				'license_key'     => '',
				'previous_key'    => $previous,
				'plan'            => '',
				'expires_at'      => null,
				'renew_url'       => '',
				'updates_allowed' => false,
				'message'         => __( 'Licence checks are not available on this site.', 'flexify-dashboard' ),
				'checked_at'      => 0,
			);
		}

		$plan = (string) ( $status->get( 'plan_name' ) ? $status->get( 'plan_name' ) : $status->get( 'plan', '' ) );

		return array(
			'available'       => true,
			'active'          => $status->is_valid(),
			'status'          => (string) $status->status(),
			'license_key'     => self::mask( $key ),
			'previous_key'    => $previous,
			'plan'            => $plan,
			'expires_at'      => $status->expires_at() ? (string) $status->expires_at() : null,
			'renew_url'       => esc_url_raw( (string) $status->get( 'renew_url', '' ) ),
			'updates_allowed' => (bool) $status->updates_allowed(),
			'message'         => (string) $status->message(),
			'checked_at'      => (int) $status->checked_at(),
		);
	}


	/**
	 * A key with only its last four characters showing.
	 *
	 * @since 2.1.0
	 * @param string $key The key.
	 * @return string
	 */
	private static function mask( $key ) {
		if ( '' === $key ) {
			return '';
		}

		return str_repeat( '•', 8 ) . substr( $key, -4 );
	}


	/**
	 * Drop the key the 2.0 licence client kept in the settings.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	private static function forget_previous_key() {
		$settings = get_option( 'flexify_dashboard_settings', array() );

		if ( ! is_array( $settings ) || ! array_key_exists( 'license_key', $settings ) ) {
			return;
		}

		$settings['license_key'] = '';
		update_option( 'flexify_dashboard_settings', $settings );
		Settings::clear_cache();
	}


	/**
	 * The answer when MDS is not running on this site.
	 *
	 * @since 2.1.0
	 * @return WP_Error
	 */
	private static function unavailable() {
		return new WP_Error(
			'flexify_dashboard_licence_unavailable',
			__( 'Licence checks are not available on this site. The PHP sodium extension may be missing.', 'flexify-dashboard' ),
			array( 'status' => 503 )
		);
	}


	/**
	 * The answer when MDS could not be reached or failed for a moment: nothing changed, try again.
	 *
	 * @since 2.1.0
	 * @param ApiException $e What the SDK threw.
	 * @return WP_Error
	 */
	private static function transient_failure( ApiException $e ) {
		$message = $e->user_message() ? $e->user_message() : __( 'The licence server did not answer. Try again in a moment.', 'flexify-dashboard' );

		return new WP_Error( 'flexify_dashboard_licence_server', $message, array( 'status' => 503 ) );
	}
}
