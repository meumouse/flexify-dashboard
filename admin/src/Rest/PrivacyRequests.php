<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use WP_Error;
use WP_Query;
use WP_REST_Request;
use WP_REST_Response;
use WP_User_Request;

defined('ABSPATH') || exit;

/**
 * Class PrivacyRequests
 *
 * The personal data requests of Tools → Export Personal Data and Erase Personal Data: listing,
 * creating, resending the confirmation, marking as completed and deleting.
 *
 * WordPress keeps a request as a post of a type with no REST route, and manages it from a list
 * table in wp-admin. Building the export file and erasing the data stay with the admin-ajax actions
 * core already has, which answer JSON page by page; each request listed here carries the nonce of
 * its action.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class PrivacyRequests {

	/**
	 * REST namespace.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private const REST_NAMESPACE = 'flexify-dashboard/v1';

	/**
	 * The two kinds of request: id => action name of core, capability, and nonce of its admin-ajax action.
	 *
	 * @since 2.1.0
	 * @var array<string, array{action: string, capability: string, nonce: string}>
	 */
	public const TYPES = array(
		'export' => array(
			'action'     => 'export_personal_data',
			'capability' => 'export_others_personal_data',
			'nonce'      => 'wp-privacy-export-personal-data-',
		),
		'erase'  => array(
			'action'     => 'remove_personal_data',
			'capability' => 'erase_others_personal_data',
			'nonce'      => 'wp-privacy-erase-personal-data-',
		),
	);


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
		$type = array(
			'type' => array(
				'type'              => 'string',
				'required'          => true,
				'enum'              => array_keys( self::TYPES ),
				'validate_callback' => 'rest_validate_request_arg',
			),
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
			'/privacy/requests/(?P<type>[a-z]+)',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( $this, 'list_requests' ),
					'permission_callback' => array( $this, 'permissions_check' ),
					'args'                => $type + array(
						'status'   => array( 'type' => 'string', 'default' => '' ),
						'search'   => array( 'type' => 'string', 'default' => '' ),
						'page'     => array( 'type' => 'integer', 'default' => 1, 'minimum' => 1 ),
						'per_page' => array( 'type' => 'integer', 'default' => 20, 'minimum' => 1, 'maximum' => 100, 'validate_callback' => 'rest_validate_request_arg' ),
					),
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( $this, 'create_request' ),
					'permission_callback' => array( $this, 'permissions_check' ),
					'args'                => $type + array(
						'identifier' => array( 'type' => 'string', 'required' => true ),
						'confirm'    => array( 'type' => 'boolean', 'default' => true ),
					),
				),
			)
		);

		foreach ( array( 'resend' => 'resend_request', 'complete' => 'complete_request' ) as $path => $callback ) {
			register_rest_route(
				self::REST_NAMESPACE,
				'/privacy/requests/(?P<type>[a-z]+)/(?P<id>\d+)/' . $path,
				array(
					'methods'             => 'POST',
					'callback'            => array( $this, $callback ),
					'permission_callback' => array( $this, 'permissions_check' ),
					'args'                => $type + $id,
				)
			);
		}

		register_rest_route(
			self::REST_NAMESPACE,
			'/privacy/requests/(?P<type>[a-z]+)/(?P<id>\d+)',
			array(
				'methods'             => 'DELETE',
				'callback'            => array( $this, 'delete_request' ),
				'permission_callback' => array( $this, 'permissions_check' ),
				'args'                => $type + $id,
			)
		);
	}


	/**
	 * Whoever may open the native screen of a kind may manage its requests.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error
	 */
	public function permissions_check( WP_REST_Request $request ) {
		$type = self::TYPES[ (string) $request['type'] ] ?? null;

		if ( $type && current_user_can( $type['capability'] ) ) {
			return true;
		}

		return new WP_Error( 'rest_forbidden', __( 'You are not allowed to manage personal data requests.', 'flexify-dashboard' ), array( 'status' => rest_authorization_required_code() ) );
	}


	/**
	 * A page of requests of a kind, newest first, with how many each status holds.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response
	 */
	public function list_requests( WP_REST_Request $request ) {
		$type = (string) $request['type'];
		$action = self::TYPES[ $type ]['action'];
		$statuses = array_keys( _wp_privacy_statuses() );
		$status = (string) $request['status'];

		$query = new WP_Query(
			array(
				'post_type'      => 'user_request',
				'post_name__in'  => array( $action ),
				'post_status'    => in_array( $status, $statuses, true ) ? $status : $statuses,
				'posts_per_page' => (int) $request['per_page'],
				'paged'          => (int) $request['page'],
				's'              => sanitize_text_field( (string) $request['search'] ),
				'orderby'        => 'date',
				'order'          => 'DESC',
			)
		);

		$items = array();

		foreach ( $query->posts as $post ) {
			$item = $this->prepare( wp_get_user_request( $post->ID ), $type );

			if ( $item ) {
				$items[] = $item;
			}
		}

		$response = rest_ensure_response( $items );

		$response->header( 'X-WP-Total', (int) $query->found_posts );
		$response->header( 'X-WP-TotalPages', max( 1, (int) $query->max_num_pages ) );

		return $response;
	}


	/**
	 * Open a request for a person, by e-mail or username.
	 *
	 * With `confirm` the person is mailed a link and the request waits for them to follow it;
	 * without it the request is taken as confirmed, as when the person asked in writing.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function create_request( WP_REST_Request $request ) {
		$type = (string) $request['type'];
		$identifier = sanitize_text_field( (string) $request['identifier'] );
		$email = $identifier;

		if ( ! is_email( $identifier ) ) {
			$user = get_user_by( 'login', $identifier );
			$email = $user ? $user->user_email : '';
		}

		if ( ! is_email( $email ) ) {
			return new WP_Error( 'rest_privacy_invalid_identifier', __( 'Type the e-mail address or the username of someone.', 'flexify-dashboard' ), array( 'status' => 422, 'fields' => array( 'identifier' => __( 'No one has this e-mail address or username.', 'flexify-dashboard' ) ) ) );
		}

		$confirm = (bool) $request['confirm'];
		$request_id = wp_create_user_request( $email, self::TYPES[ $type ]['action'], array(), $confirm ? 'pending' : 'confirmed' );

		if ( is_wp_error( $request_id ) ) {
			return new WP_Error( $request_id->get_error_code(), wp_strip_all_tags( $request_id->get_error_message() ), array( 'status' => 422, 'fields' => array( 'identifier' => wp_strip_all_tags( $request_id->get_error_message() ) ) ) );
		}

		if ( $confirm ) {
			wp_send_user_request( $request_id );
		}

		$response = rest_ensure_response( $this->prepare( wp_get_user_request( $request_id ), $type ) );
		$response->set_status( 201 );

		return $response;
	}


	/**
	 * Mail the confirmation link again.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function resend_request( WP_REST_Request $request ) {
		$found = $this->find( $request );

		if ( is_wp_error( $found ) ) {
			return $found;
		}

		$sent = wp_send_user_request( $found->ID );

		if ( is_wp_error( $sent ) ) {
			return new WP_Error( $sent->get_error_code(), wp_strip_all_tags( $sent->get_error_message() ), array( 'status' => 500 ) );
		}

		// A request that failed to be confirmed goes back to waiting, as on the native screen.
		wp_update_post(
			array(
				'ID'          => $found->ID,
				'post_status' => 'request-pending',
			)
		);

		return rest_ensure_response( $this->prepare( wp_get_user_request( $found->ID ), (string) $request['type'] ) );
	}


	/**
	 * Mark a request as completed.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function complete_request( WP_REST_Request $request ) {
		$found = $this->find( $request );

		if ( is_wp_error( $found ) ) {
			return $found;
		}

		require_once ABSPATH . 'wp-admin/includes/privacy-tools.php';

		$done = _wp_privacy_completed_request( $found->ID );

		if ( is_wp_error( $done ) ) {
			return new WP_Error( $done->get_error_code(), wp_strip_all_tags( $done->get_error_message() ), array( 'status' => 500 ) );
		}

		return rest_ensure_response( $this->prepare( wp_get_user_request( $found->ID ), (string) $request['type'] ) );
	}


	/**
	 * Delete a request. The data it was about is not touched.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function delete_request( WP_REST_Request $request ) {
		$found = $this->find( $request );

		if ( is_wp_error( $found ) ) {
			return $found;
		}

		if ( ! wp_delete_post( $found->ID, true ) ) {
			return new WP_Error( 'rest_privacy_not_deleted', __( 'The request could not be deleted.', 'flexify-dashboard' ), array( 'status' => 500 ) );
		}

		return rest_ensure_response( array( 'deleted' => true ) );
	}


	/**
	 * The request of the address, when it is of the kind of the address.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_User_Request|WP_Error
	 */
	private function find( WP_REST_Request $request ) {
		$found = wp_get_user_request( (int) $request['id'] );

		if ( ! $found || self::TYPES[ (string) $request['type'] ]['action'] !== $found->action_name ) {
			return new WP_Error( 'rest_privacy_invalid_request', __( 'This request does not exist.', 'flexify-dashboard' ), array( 'status' => 404 ) );
		}

		return $found;
	}


	/**
	 * A request as the screen draws it.
	 *
	 * @since 2.1.0
	 * @param WP_User_Request|false $found Request.
	 * @param string                $type `export` or `erase`.
	 * @return array|null
	 */
	private function prepare( $found, $type ) {
		if ( ! $found ) {
			return null;
		}

		return array(
			'id'        => (int) $found->ID,
			'email'     => (string) $found->email,
			// `request-pending` and its siblings, without the prefix.
			'status'    => str_replace( 'request-', '', (string) $found->status ),
			'requested' => $found->created_timestamp ? gmdate( 'Y-m-d\TH:i:s', (int) $found->created_timestamp ) : '',
			'confirmed' => $found->confirmed_timestamp ? gmdate( 'Y-m-d\TH:i:s', (int) $found->confirmed_timestamp ) : '',
			'completed' => $found->completed_timestamp ? gmdate( 'Y-m-d\TH:i:s', (int) $found->completed_timestamp ) : '',
			// For the admin-ajax action of core that does the work (`security`).
			'nonce'     => wp_create_nonce( self::TYPES[ $type ]['nonce'] . $found->ID ),
		);
	}
}
