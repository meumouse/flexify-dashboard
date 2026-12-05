<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use MeuMouse\Flexify_Dashboard\Integrations\PixelYourSite\Adapter;

use WP_Error;
use WP_REST_Response;
use WP_REST_Server;

defined('ABSPATH') || exit;

/**
 * Class PixelYourSite
 *
 * What PixelYourSite knows about the store's purchases, as routes.
 *
 * The plugin draws its report with PHP templates on the native screens and has no route to read it
 * from, so these answer the same data for the dashboard widgets. Everything comes through
 * `Integrations\PixelYourSite\Adapter`; a route answers 404 when the adapter no longer finds what
 * it reads, and the widget says so instead of drawing zeros.
 *
 * The purchase report asks for the plugin's own `manage_pys_reports`; how the tracking is set up
 * asks for `manage_pys`, the capability of the plugin's settings.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class PixelYourSite {

	/**
	 * REST namespace.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const NAMESPACE = 'flexify-dashboard/v1';


	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
	}


	/**
	 * Register the routes, only with the plugin's report available.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_routes() {
		if ( ! Adapter::is_available() ) {
			return;
		}

		register_rest_route( self::NAMESPACE, '/pixelyoursite/summary', array(
			'methods' => WP_REST_Server::READABLE,
			'callback' => array( $this, 'get_summary' ),
			'permission_callback' => array( Adapter::class, 'can_view_reports' ),
		) );

		register_rest_route( self::NAMESPACE, '/pixelyoursite/audit', array(
			'methods' => WP_REST_Server::READABLE,
			'callback' => array( $this, 'get_audit' ),
			'permission_callback' => array( Adapter::class, 'can_view_settings' ),
		) );

		register_rest_route( self::NAMESPACE, '/pixelyoursite/sources', array(
			'methods' => WP_REST_Server::READABLE,
			'callback' => array( $this, 'get_sources' ),
			'permission_callback' => array( Adapter::class, 'can_view_reports' ),
		) );

		register_rest_route( self::NAMESPACE, '/pixelyoursite/summary-email', array(
			'methods' => WP_REST_Server::CREATABLE,
			'callback' => array( $this, 'send_summary_email' ),
			'permission_callback' => array( Adapter::class, 'can_send_summary' ),
		) );
	}


	/**
	 * Where the paid orders of the report's window came from.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_sources() {
		return self::answer( Adapter::sources() );
	}


	/**
	 * Send the purchase summary e-mail to whoever asked, as a test.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response|WP_Error
	 */
	public function send_summary_email() {
		$recipient = Adapter::send_test_summary();

		if ( null === $recipient ) {
			return self::answer( null );
		}

		if ( '' === $recipient ) {
			return new WP_Error(
				'flexify_dashboard_pixelyoursite_email_failed',
				__( 'The e-mail could not be sent. Check that this site can send e-mail.', 'flexify-dashboard' ),
				array( 'status' => 500 )
			);
		}

		return rest_ensure_response( array(
			'recipient' => $recipient,
			/* translators: %s: e-mail address */
			'message' => sprintf( __( 'Sent to %s.', 'flexify-dashboard' ), $recipient ),
		) );
	}


	/**
	 * The purchases of the report's window.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_summary() {
		return self::answer( Adapter::summary() );
	}


	/**
	 * How the tracking is set up, as a list of checks.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_audit() {
		$checks = Adapter::audit();

		return self::answer( null === $checks ? null : array( 'checks' => $checks ) );
	}


	/**
	 * What the adapter read, or a 404 when the plugin no longer has it.
	 *
	 * @since 2.1.0
	 * @param array|null $data Data from the adapter.
	 * @return WP_REST_Response|WP_Error
	 */
	private static function answer( $data ) {
		if ( null === $data ) {
			return new WP_Error(
				'flexify_dashboard_pixelyoursite_unavailable',
				__( 'This version of PixelYourSite does not offer this data.', 'flexify-dashboard' ),
				array( 'status' => 404 )
			);
		}

		return rest_ensure_response( $data );
	}
}
