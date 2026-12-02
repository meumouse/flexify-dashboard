<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use MeuMouse\Flexify_Dashboard\Options\SiteScreens\Privacy;
use MeuMouse\Flexify_Dashboard\Options\SiteSettingsSchema;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

defined('ABSPATH') || exit;

/**
 * Class SiteSettings
 *
 * The WordPress settings screens over REST: the schema of a screen and its save.
 *
 * `wp/v2/settings` only knows the options registered with `show_in_rest` and stores them as plain
 * values; these screens also have options that send a confirmation e-mail, install a language pack
 * or live in two options at once (`SiteSettingsSchema::save()`), so they get a route of their own.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class SiteSettings {

	/**
	 * REST namespace.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private const REST_NAMESPACE = 'flexify-dashboard/v1';


	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
	}


	/**
	 * Register the routes.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_routes() {
		$screen = array(
			'screen' => array(
				'type'              => 'string',
				'required'          => true,
				'enum'              => array_keys( SiteSettingsSchema::SCREENS ),
				'sanitize_callback' => 'sanitize_key',
				// Not applied by default to a route registered by hand: without it `enum` is decoration.
				'validate_callback' => 'rest_validate_request_arg',
			),
		);

		// Before the pattern below, which would otherwise take `privacy/page` for a screen name.
		register_rest_route(
			self::REST_NAMESPACE,
			'/site-settings/privacy/page',
			array(
				'methods'             => 'POST',
				'callback'            => array( $this, 'create_privacy_page' ),
				'permission_callback' => array( $this, 'privacy_permissions_check' ),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/site-settings/(?P<screen>[a-z-]+)',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( $this, 'get_screen' ),
					'permission_callback' => array( $this, 'permissions_check' ),
					'args'                => $screen,
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( $this, 'save_screen' ),
					'permission_callback' => array( $this, 'permissions_check' ),
					'args'                => $screen + array(
						'values' => array(
							'type'     => 'object',
							'required' => true,
						),
					),
				),
			)
		);
	}


	/**
	 * Whether the current user manages the privacy settings.
	 *
	 * @since 2.1.0
	 * @return true|WP_Error
	 */
	public function privacy_permissions_check() {
		if ( current_user_can( 'manage_privacy_options' ) && current_user_can( 'publish_pages' ) ) {
			return true;
		}

		return new WP_Error( 'rest_forbidden', __( 'You are not allowed to create the privacy policy page.', 'flexify-dashboard' ), array( 'status' => rest_authorization_required_code() ) );
	}


	/**
	 * Create the privacy policy page from WordPress's template and answer with the screen.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response|WP_Error
	 */
	public function create_privacy_page() {
		$page_id = Privacy::create_page();

		if ( is_wp_error( $page_id ) ) {
			return $page_id;
		}

		return rest_ensure_response( SiteSettingsSchema::get_boot( 'privacy' ) );
	}


	/**
	 * Only who may open the native screen may read or change it here.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error
	 */
	public function permissions_check( WP_REST_Request $request ) {
		if ( current_user_can( SiteSettingsSchema::get_capability( (string) $request['screen'] ) ) ) {
			return true;
		}

		return new WP_Error( 'rest_forbidden', __( 'You are not allowed to manage these settings.', 'flexify-dashboard' ), array( 'status' => rest_authorization_required_code() ) );
	}


	/**
	 * The schema of a screen.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response
	 */
	public function get_screen( WP_REST_Request $request ) {
		return rest_ensure_response( SiteSettingsSchema::get_boot( (string) $request['screen'] ) );
	}


	/**
	 * Store the values of a screen and answer with it as stored now.
	 *
	 * A refused value is not a failed request: the rest was stored, and the answer names the fields
	 * that were not (`errors`), next to the schema with the values WordPress kept.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response
	 */
	public function save_screen( WP_REST_Request $request ) {
		$screen = (string) $request['screen'];
		$result = SiteSettingsSchema::save( $screen, (array) $request['values'] );

		return rest_ensure_response( SiteSettingsSchema::get_boot( $screen ) + $result );
	}
}
