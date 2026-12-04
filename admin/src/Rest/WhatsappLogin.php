<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use MeuMouse\Flexify_Dashboard\Pages\Login as LoginPage;
use MeuMouse\Flexify_Dashboard\Security\WhatsappLogin as WhatsappLoginService;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

defined('ABSPATH') || exit;

/**
 * Class WhatsappLogin
 *
 * The routes of signing in with a WhatsApp code (Security\WhatsappLogin): asking for a code and
 * signing in with it, for somebody who is not signed in, and the number of a user, for who may
 * edit that user.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class WhatsappLogin {

	/**
	 * REST namespace.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private const REST_NAMESPACE = 'flexify-dashboard/v1';

	/**
	 * Login page service: it owns the login screen's nonce and the reCAPTCHA.
	 *
	 * @since 2.1.0
	 * @var LoginPage
	 */
	private $login_page;


	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @param LoginPage $login_page Login page instance.
	 * @return void
	 */
	public function __construct( LoginPage $login_page ) {
		$this->login_page = $login_page;

		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
	}


	/**
	 * Register the REST API routes.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_routes() {
		register_rest_route(
			self::REST_NAMESPACE,
			'/login/whatsapp/request-code',
			array(
				'methods' => 'POST',
				'callback' => array( $this, 'request_code' ),
				'permission_callback' => '__return_true',
				'args' => array(
					'phone' => array( 'type' => 'string', 'required' => true ),
					'login_nonce' => array( 'type' => 'string', 'required' => true ),
					'g_recaptcha_response' => array( 'type' => 'string', 'default' => '' ),
				),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/login/whatsapp/verify-code',
			array(
				'methods' => 'POST',
				'callback' => array( $this, 'verify_code' ),
				'permission_callback' => '__return_true',
				'args' => array(
					'phone' => array( 'type' => 'string', 'required' => true ),
					'code' => array( 'type' => 'string', 'required' => true ),
					'remember' => array( 'type' => 'boolean', 'default' => false ),
					'redirect_to' => array( 'type' => 'string', 'default' => '' ),
					'login_nonce' => array( 'type' => 'string', 'required' => true ),
				),
			)
		);

		$id = array(
			'id' => array(
				'required' => true,
				'sanitize_callback' => 'absint',
			),
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/users/(?P<id>\d+)/whatsapp',
			array(
				array(
					'methods' => 'GET',
					'callback' => array( $this, 'get_number' ),
					'permission_callback' => array( $this, 'user_permissions_check' ),
					'args' => $id,
				),
				array(
					'methods' => 'POST',
					'callback' => array( $this, 'save_number' ),
					'permission_callback' => array( $this, 'user_permissions_check' ),
					'args' => $id + array( 'number' => array( 'type' => 'string', 'required' => true ) ),
				),
			)
		);
	}


	/**
	 * Send a code to the account that owns a number. The reCAPTCHA is asked for here, where a
	 * message is sent; the code itself is what guards the next step.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request The request object.
	 * @return WP_REST_Response|WP_Error
	 */
	public function request_code( WP_REST_Request $request ) {
		$allowed = $this->login_page->verify_login_screen_request( $request->get_param( 'login_nonce' ), (string) $request->get_param( 'g_recaptcha_response' ) );

		if ( is_wp_error( $allowed ) ) {
			return $allowed;
		}

		$sent = WhatsappLoginService::request_code( (string) $request->get_param( 'phone' ) );

		return is_wp_error( $sent ) ? $sent : new WP_REST_Response( $sent, 200 );
	}


	/**
	 * Sign in with the code a number received.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request The request object.
	 * @return WP_REST_Response|WP_Error
	 */
	public function verify_code( WP_REST_Request $request ) {
		$allowed = $this->login_page->verify_login_screen_request( $request->get_param( 'login_nonce' ) );

		if ( is_wp_error( $allowed ) ) {
			return $allowed;
		}

		$user = WhatsappLoginService::verify_code(
			(string) $request->get_param( 'phone' ),
			(string) $request->get_param( 'code' ),
			rest_sanitize_boolean( $request->get_param( 'remember' ) )
		);

		if ( is_wp_error( $user ) ) {
			return $user;
		}

		return new WP_REST_Response(
			array(
				'redirect_to' => wp_validate_redirect( (string) $request->get_param( 'redirect_to' ), admin_url() ),
			),
			200
		);
	}


	/**
	 * Only somebody who may edit this user reads or changes their number — the user themself
	 * included, whatever their role.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request The request object.
	 * @return bool|WP_Error
	 */
	public function user_permissions_check( WP_REST_Request $request ) {
		$user_id = absint( $request['id'] );

		if ( ! current_user_can( 'edit_user', $user_id ) ) {
			return new WP_Error( 'rest_forbidden', __( 'Sorry, you are not allowed to manage this user.', 'flexify-dashboard' ), array( 'status' => rest_authorization_required_code() ) );
		}

		// Asked after the capability: who may not edit users is not told which ids exist.
		if ( ! get_userdata( $user_id ) ) {
			return new WP_Error( 'rest_user_invalid_id', __( 'Invalid user ID.', 'flexify-dashboard' ), array( 'status' => 404 ) );
		}

		return true;
	}


	/**
	 * The number of a user and whether it signs them in.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request The request object.
	 * @return WP_REST_Response
	 */
	public function get_number( WP_REST_Request $request ) {
		return new WP_REST_Response( $this->number_state( absint( $request['id'] ) ), 200 );
	}


	/**
	 * Save the number of a user; an empty one removes it.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request The request object.
	 * @return WP_REST_Response|WP_Error
	 */
	public function save_number( WP_REST_Request $request ) {
		$user_id = absint( $request['id'] );
		$saved = WhatsappLoginService::set_number( $user_id, (string) $request->get_param( 'number' ) );

		return is_wp_error( $saved ) ? $saved : new WP_REST_Response( $this->number_state( $user_id ), 200 );
	}


	/**
	 * What the profile shows about the number of a user.
	 *
	 * @since 2.1.0
	 * @param int $user_id User.
	 * @return array `enabled`: the site offers the sign in; `number`: international, or empty;
	 *               `allowed`: this account may sign in with a code; `default_country`: ISO code
	 *               the number field opens on.
	 */
	private function number_state( int $user_id ): array {
		return array(
			'enabled' => WhatsappLoginService::is_enabled(),
			'number' => WhatsappLoginService::get_number( $user_id ),
			'allowed' => WhatsappLoginService::may_sign_in( get_userdata( $user_id ) ),
			'default_country' => WhatsappLoginService::default_country(),
		);
	}
}
