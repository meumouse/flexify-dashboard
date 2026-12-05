<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use MeuMouse\Flexify_Dashboard\Users\ProfileFields;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

defined('ABSPATH') || exit;

/**
 * Class UserFields
 *
 * The profile fields a site adds to its users: their definitions, a user's values, and how complete
 * that user's profile is.
 *
 * `wp/v2/users` only carries meta registered for REST one by one, and knows nothing of labels,
 * types or order; these routes answer the form whole.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class UserFields {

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
		// The phone of the account travels with the user it belongs to: `wp/v2/users` reads and
		// writes it as `phone`, so the profile form saves it in the same request as the name.
		register_rest_field(
			'user',
			'phone',
			array(
				'get_callback'    => function ( $user ) {
					return ProfileFields::phone( (int) $user['id'] );
				},
				'update_callback' => function ( $value, $user ) {
					return ProfileFields::set_phone( (int) $user->ID, is_scalar( $value ) ? (string) $value : '' );
				},
				'schema'          => array(
					'description' => __( 'Phone of the account, in international form.', 'flexify-dashboard' ),
					'type'        => 'string',
					'context'     => array( 'edit' ),
				),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/user-fields',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( $this, 'get_definitions' ),
					'permission_callback' => array( $this, 'can_read_definitions' ),
				),
				array(
					'methods'             => 'PUT',
					'callback'            => array( $this, 'save_definitions' ),
					'permission_callback' => array( $this, 'can_manage_definitions' ),
					'args'                => array(
						'fields' => array(
							'type'     => 'array',
							'required' => true,
							'items'    => array( 'type' => 'object' ),
						),
					),
				),
			)
		);

		$id = array(
			'id' => array(
				'type'              => 'integer',
				'required'          => true,
				'sanitize_callback' => function ( $value ) {
					return absint( $value );
				},
			),
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/users/(?P<id>\d+)/fields',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( $this, 'get_values' ),
					'permission_callback' => array( $this, 'can_edit_user' ),
					'args'                => $id,
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( $this, 'save_values' ),
					'permission_callback' => array( $this, 'can_edit_user' ),
					'args'                => $id,
				),
			)
		);
	}


	/**
	 * Whoever edits users sees which fields there are.
	 *
	 * @since 2.1.0
	 * @return true|WP_Error
	 */
	public function can_read_definitions() {
		return current_user_can( 'edit_users' ) ? true : $this->forbidden( __( 'You are not allowed to see the profile fields.', 'flexify-dashboard' ) );
	}


	/**
	 * Deciding which fields a profile has is a setting of the site.
	 *
	 * @since 2.1.0
	 * @return true|WP_Error
	 */
	public function can_manage_definitions() {
		return current_user_can( 'manage_options' ) ? true : $this->forbidden( __( 'You are not allowed to change the profile fields.', 'flexify-dashboard' ) );
	}


	/**
	 * Whoever may edit the user may read and fill in their fields. That includes the user themself.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error
	 */
	public function can_edit_user( WP_REST_Request $request ) {
		return current_user_can( 'edit_user', (int) $request['id'] ) ? true : $this->forbidden( __( 'You are not allowed to edit this user.', 'flexify-dashboard' ) );
	}


	/**
	 * The field definitions.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response
	 */
	public function get_definitions() {
		return rest_ensure_response( array( 'fields' => ProfileFields::all() ) );
	}


	/**
	 * Replace the field definitions.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function save_definitions( WP_REST_Request $request ) {
		$saved = ProfileFields::save( $request->get_param( 'fields' ) );

		return is_wp_error( $saved ) ? $saved : rest_ensure_response( array( 'fields' => $saved ) );
	}


	/**
	 * A user's fields with their values, and how complete the profile is.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_values( WP_REST_Request $request ) {
		$user_id = (int) $request['id'];

		if ( ! get_userdata( $user_id ) ) {
			return new WP_Error( 'rest_user_invalid', __( 'This user does not exist.', 'flexify-dashboard' ), array( 'status' => 404 ) );
		}

		return rest_ensure_response(
			array(
				'fields'     => ProfileFields::for_user( $user_id, $this->only_own_fields() ),
				'completion' => ProfileFields::completion( $user_id ),
			)
		);
	}


	/**
	 * Store a user's values. The body is `key => value`, the shape the form of Account Genius posts.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function save_values( WP_REST_Request $request ) {
		$user_id = (int) $request['id'];

		if ( ! get_userdata( $user_id ) ) {
			return new WP_Error( 'rest_user_invalid', __( 'This user does not exist.', 'flexify-dashboard' ), array( 'status' => 404 ) );
		}

		$input = $request->get_json_params();
		$saved = ProfileFields::update( $user_id, is_array( $input ) ? $input : $request->get_body_params(), $this->only_own_fields() );

		return is_wp_error( $saved ) ? $saved : $this->get_values( $request );
	}


	/**
	 * Someone who only edits themself gets the fields meant for them, not the ones the staff keeps.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	private function only_own_fields() {
		return ! current_user_can( 'edit_users' );
	}


	/**
	 * A refusal, signed out or not.
	 *
	 * @since 2.1.0
	 * @param string $message Message.
	 * @return WP_Error
	 */
	private function forbidden( $message ) {
		return new WP_Error( 'rest_forbidden', $message, array( 'status' => rest_authorization_required_code() ) );
	}
}
