<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use MeuMouse\Flexify_Dashboard\Integrations\ACF\Adapter;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined('ABSPATH') || exit;

/**
 * Class ACF
 *
 * The custom fields Advanced Custom Fields adds to an object, as routes.
 *
 * ACF's own `acf` field of the `wp/v2` routes is not enough for a form: it exists only for the
 * field groups someone switched "Show in REST API" on for, carries no layout fields, no settings
 * of a field (choices, conditional logic, width) and answers values formatted for a theme. So the
 * form is described here, by `Integrations\ACF\Adapter`:
 *
 * - `GET  acf/form`     the field groups of an object, their fields and what is stored;
 * - `POST acf/validate` checks values without storing them, so a screen can refuse to save the
 *                       object while one of its fields is wrong;
 * - `POST acf/values`   checks and stores;
 * - `GET  acf/choices`  one page of what a field that points at something else (a post, a term,
 *                       a user) can point at, narrowed the way the field's own list is.
 *
 * A value that is not valid answers 422 with the messages by field key in `data.fields`.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class ACF {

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
	 * Register the routes, only with ACF available.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_routes() {
		if ( ! Adapter::is_available() ) {
			return;
		}

		$target = array(
			'object' => array(
				'type' => 'string',
				'required' => true,
				'enum' => Adapter::OBJECTS,
			),
			'id' => array(
				'type' => 'integer',
				'default' => 0,
				'minimum' => 0,
			),
			'context' => array(
				'type' => 'object',
				'default' => array(),
			),
		);

		$values = array(
			'values' => array(
				'type' => 'object',
				'required' => true,
			),
		);

		register_rest_route( self::NAMESPACE, '/acf/form', array(
			'methods' => WP_REST_Server::READABLE,
			'callback' => array( $this, 'get_form' ),
			'permission_callback' => array( $this, 'can_edit' ),
			'args' => $target,
		) );

		register_rest_route( self::NAMESPACE, '/acf/choices', array(
			'methods' => WP_REST_Server::READABLE,
			'callback' => array( $this, 'get_choices' ),
			'permission_callback' => array( $this, 'can_edit' ),
			'args' => $target + array(
				'field' => array(
					'type' => 'string',
					'required' => true,
				),
				'search' => array(
					'type' => 'string',
					'default' => '',
				),
				'page' => array(
					'type' => 'integer',
					'default' => 1,
					'minimum' => 1,
				),
			),
		) );

		register_rest_route( self::NAMESPACE, '/acf/validate', array(
			'methods' => WP_REST_Server::CREATABLE,
			'callback' => array( $this, 'validate' ),
			'permission_callback' => array( $this, 'can_edit' ),
			'args' => $target + $values,
		) );

		register_rest_route( self::NAMESPACE, '/acf/values', array(
			'methods' => WP_REST_Server::CREATABLE,
			'callback' => array( $this, 'save' ),
			'permission_callback' => array( $this, 'can_edit' ),
			'args' => $target + $values,
		) );
	}


	/**
	 * Whether the current user may edit the object the request is about.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return bool
	 */
	public function can_edit( WP_REST_Request $request ) {
		return Adapter::can_edit( (string) $request['object'], (int) $request['id'], (array) $request['context'] );
	}


	/**
	 * The form of an object.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_form( WP_REST_Request $request ) {
		return rest_ensure_response( Adapter::form( (string) $request['object'], (int) $request['id'], (array) $request['context'] ) );
	}


	/**
	 * What a field can point at.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_choices( WP_REST_Request $request ) {
		return rest_ensure_response( Adapter::choices( (string) $request['object'], (int) $request['id'], (string) $request['field'], (string) $request['search'], (int) $request['page'], (array) $request['context'] ) );
	}


	/**
	 * Check values without storing them.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function validate( WP_REST_Request $request ) {
		return self::answer( Adapter::validate( (string) $request['object'], (int) $request['id'], (array) $request['values'], (array) $request['context'] ) );
	}


	/**
	 * Check and store values, and answer the form as it is now.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function save( WP_REST_Request $request ) {
		$saved = Adapter::save( (string) $request['object'], (int) $request['id'], (array) $request['values'], (array) $request['context'] );

		if ( true !== $saved ) {
			return self::answer( $saved );
		}

		return $this->get_form( $request );
	}


	/**
	 * Answer of a validation: nothing when every value is valid, 422 with the messages otherwise.
	 *
	 * @since 2.1.0
	 * @param array|WP_Error $errors Messages by field key, or the error that stopped the validation.
	 * @return WP_REST_Response|WP_Error
	 */
	private static function answer( $errors ) {
		if ( is_wp_error( $errors ) ) {
			return $errors;
		}

		if ( ! $errors ) {
			return rest_ensure_response( array( 'valid' => true ) );
		}

		return new WP_Error(
			'flexify_dashboard_acf_invalid',
			__( 'Some fields need your attention.', 'flexify-dashboard' ),
			array( 'status' => 422, 'fields' => $errors )
		);
	}
}
