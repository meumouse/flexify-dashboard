<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

defined('ABSPATH') || exit;

/**
 * Class UserAccount
 *
 * Account actions of a user that `wp/v2/users` does not have: sending the password reset link.
 *
 * The native profile screen does it through an admin-ajax action tied to a nonce printed on that
 * screen; here it is a route, guarded by the same capability.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class UserAccount {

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
	 * Register the route.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_routes() {
		register_rest_route(
			self::REST_NAMESPACE,
			'/users/(?P<id>\d+)/password-reset',
			array(
				'methods'             => 'POST',
				'callback'            => array( $this, 'send_reset_link' ),
				'permission_callback' => array( $this, 'permissions_check' ),
				'args'                => array(
					'id' => array(
						'type'              => 'integer',
						'required'          => true,
						'sanitize_callback' => function ( $value ) {
							return absint( $value );
						},
					),
				),
			)
		);
	}


	/**
	 * Whoever may edit the user may send them the link.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error
	 */
	public function permissions_check( WP_REST_Request $request ) {
		if ( current_user_can( 'edit_user', (int) $request['id'] ) ) {
			return true;
		}

		return new WP_Error( 'rest_forbidden', __( 'You are not allowed to edit this user.', 'flexify-dashboard' ), array( 'status' => rest_authorization_required_code() ) );
	}


	/**
	 * E-mail the user a link to choose a new password. Their current one keeps working until they do.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function send_reset_link( WP_REST_Request $request ) {
		$user = get_userdata( (int) $request['id'] );

		if ( ! $user ) {
			return new WP_Error( 'rest_user_invalid', __( 'This user does not exist.', 'flexify-dashboard' ), array( 'status' => 404 ) );
		}

		$sent = retrieve_password( $user->user_login );

		if ( is_wp_error( $sent ) ) {
			return new WP_Error( $sent->get_error_code(), wp_strip_all_tags( $sent->get_error_message() ), array( 'status' => 500 ) );
		}

		return rest_ensure_response( array( 'sent' => true ) );
	}
}
