<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_Term;

defined('ABSPATH') || exit;

/**
 * Class Terms
 *
 * Terms of a taxonomy that has an admin screen but no REST route of its own.
 *
 * Categories, tags and every taxonomy registered with `show_in_rest` are read and written through
 * `wp/v2`. A taxonomy registered without it still has `edit-tags.php` in wp-admin, and the panel
 * replaces that screen too; this route answers for those, in the shape `wp/v2` answers a term.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class Terms {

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
		$taxonomy = array(
			'taxonomy' => array(
				'type'              => 'string',
				'required'          => true,
				'sanitize_callback' => 'sanitize_key',
			),
		);

		// Closures, not function names: REST passes the request as a second argument, and
		// `sanitize_title()` takes its second argument for a fallback title.
		$fields = array(
			'name'        => array(
				'type'              => 'string',
				'sanitize_callback' => function ( $value ) {
					return sanitize_text_field( (string) $value );
				},
			),
			'slug'        => array(
				'type'              => 'string',
				'sanitize_callback' => function ( $value ) {
					return sanitize_title( (string) $value );
				},
			),
			'description' => array(
				'type'              => 'string',
				'sanitize_callback' => function ( $value ) {
					return wp_kses_post( (string) $value );
				},
			),
			'parent'      => array(
				'type'              => 'integer',
				'sanitize_callback' => function ( $value ) {
					return absint( $value );
				},
			),
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/terms/(?P<taxonomy>[a-z0-9_-]+)',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( $this, 'list_terms' ),
					'permission_callback' => array( $this, 'can_manage' ),
					'args'                => $taxonomy + array(
						'search'   => array( 'type' => 'string', 'default' => '', 'sanitize_callback' => 'sanitize_text_field' ),
						'page'     => array( 'type' => 'integer', 'default' => 1, 'minimum' => 1, 'sanitize_callback' => 'absint' ),
						'per_page' => array( 'type' => 'integer', 'default' => 20, 'minimum' => 1, 'maximum' => 100, 'sanitize_callback' => 'absint', 'validate_callback' => 'rest_validate_request_arg' ),
						'orderby'  => array( 'type' => 'string', 'default' => 'name', 'enum' => array( 'name', 'slug', 'count', 'id' ), 'validate_callback' => 'rest_validate_request_arg' ),
						'order'    => array( 'type' => 'string', 'default' => 'asc', 'enum' => array( 'asc', 'desc' ), 'validate_callback' => 'rest_validate_request_arg' ),
					),
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( $this, 'create_term' ),
					'permission_callback' => array( $this, 'can_edit' ),
					'args'                => $taxonomy + $fields,
				),
			)
		);

		$term = $taxonomy + array(
			'id' => array( 'type' => 'integer', 'required' => true, 'sanitize_callback' => 'absint' ),
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/terms/(?P<taxonomy>[a-z0-9_-]+)/(?P<id>\d+)',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( $this, 'get_term' ),
					'permission_callback' => array( $this, 'can_manage' ),
					'args'                => $term,
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( $this, 'update_term' ),
					'permission_callback' => array( $this, 'can_edit_term' ),
					'args'                => $term + $fields,
				),
				array(
					'methods'             => 'DELETE',
					'callback'            => array( $this, 'delete_term' ),
					'permission_callback' => array( $this, 'can_delete_term' ),
					'args'                => $term,
				),
			)
		);
	}


	/**
	 * The taxonomy of a request, when it is one wp-admin gives a screen to.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return \WP_Taxonomy|WP_Error
	 */
	private function taxonomy( WP_REST_Request $request ) {
		$taxonomy = get_taxonomy( (string) $request['taxonomy'] );

		if ( ! $taxonomy || ! $taxonomy->show_ui ) {
			return new WP_Error( 'rest_taxonomy_invalid', __( 'This taxonomy does not exist.', 'flexify-dashboard' ), array( 'status' => 404 ) );
		}

		return $taxonomy;
	}


	/**
	 * Check a capability of the taxonomy, or a meta capability of one term.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @param string          $capability Key of the taxonomy's `cap` object, or a meta capability.
	 * @param bool            $for_term Whether the capability is about the term of the request.
	 * @return true|WP_Error
	 */
	private function allowed( WP_REST_Request $request, $capability, $for_term = false ) {
		$taxonomy = $this->taxonomy( $request );

		if ( is_wp_error( $taxonomy ) ) {
			return $taxonomy;
		}

		$can = $for_term ? current_user_can( $capability, (int) $request['id'] ) : current_user_can( $taxonomy->cap->$capability );

		if ( $can ) {
			return true;
		}

		return new WP_Error( 'rest_forbidden', __( 'You are not allowed to manage these terms.', 'flexify-dashboard' ), array( 'status' => rest_authorization_required_code() ) );
	}


	/**
	 * Whoever may open the native screen may list.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error
	 */
	public function can_manage( WP_REST_Request $request ) {
		return $this->allowed( $request, 'manage_terms' );
	}


	/**
	 * Whether the user may add terms.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error
	 */
	public function can_edit( WP_REST_Request $request ) {
		return $this->allowed( $request, 'edit_terms' );
	}


	/**
	 * Whether the user may change the term of the request.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error
	 */
	public function can_edit_term( WP_REST_Request $request ) {
		return $this->allowed( $request, 'edit_term', true );
	}


	/**
	 * Whether the user may delete the term of the request.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error
	 */
	public function can_delete_term( WP_REST_Request $request ) {
		return $this->allowed( $request, 'delete_term', true );
	}


	/**
	 * A page of terms.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function list_terms( WP_REST_Request $request ) {
		$taxonomy = (string) $request['taxonomy'];
		$per_page = (int) $request['per_page'];

		$query = array(
			'taxonomy'   => $taxonomy,
			'hide_empty' => false,
			'search'     => (string) $request['search'],
			'orderby'    => (string) $request['orderby'],
			'order'      => (string) $request['order'],
		);

		$total = (int) wp_count_terms( $query );

		$terms = get_terms(
			$query + array(
				'number' => $per_page,
				'offset' => ( (int) $request['page'] - 1 ) * $per_page,
			)
		);

		if ( is_wp_error( $terms ) ) {
			return $terms;
		}

		$response = rest_ensure_response( array_map( array( $this, 'prepare' ), $terms ) );

		$response->header( 'X-WP-Total', $total );
		$response->header( 'X-WP-TotalPages', (int) ceil( $total / $per_page ) );

		return $response;
	}


	/**
	 * One term.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_term( WP_REST_Request $request ) {
		$term = $this->find( $request );

		return is_wp_error( $term ) ? $term : rest_ensure_response( $this->prepare( $term ) );
	}


	/**
	 * Add a term.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function create_term( WP_REST_Request $request ) {
		$name = trim( (string) $request['name'] );

		if ( '' === $name ) {
			return new WP_Error( 'rest_term_name_required', __( 'A term needs a name.', 'flexify-dashboard' ), array( 'status' => 422, 'fields' => array( 'name' => __( 'A term needs a name.', 'flexify-dashboard' ) ) ) );
		}

		$result = wp_insert_term( $name, (string) $request['taxonomy'], $this->term_args( $request ) );

		if ( is_wp_error( $result ) ) {
			return $this->refused( $result );
		}

		$response = rest_ensure_response( $this->prepare( get_term( $result['term_id'], (string) $request['taxonomy'] ) ) );
		$response->set_status( 201 );

		return $response;
	}


	/**
	 * Change a term.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function update_term( WP_REST_Request $request ) {
		$term = $this->find( $request );

		if ( is_wp_error( $term ) ) {
			return $term;
		}

		$args = $this->term_args( $request );

		if ( $request->has_param( 'name' ) ) {
			$args['name'] = (string) $request['name'];
		}

		$result = wp_update_term( $term->term_id, $term->taxonomy, $args );

		if ( is_wp_error( $result ) ) {
			return $this->refused( $result );
		}

		return rest_ensure_response( $this->prepare( get_term( $term->term_id, $term->taxonomy ) ) );
	}


	/**
	 * Delete a term. Terms have no trash: it is gone.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function delete_term( WP_REST_Request $request ) {
		$term = $this->find( $request );

		if ( is_wp_error( $term ) ) {
			return $term;
		}

		$previous = $this->prepare( $term );
		$deleted = wp_delete_term( $term->term_id, $term->taxonomy );

		// `0` is core's answer for the default term of a taxonomy, which cannot be deleted.
		if ( true !== $deleted ) {
			return new WP_Error( 'rest_cannot_delete', __( 'This term cannot be deleted.', 'flexify-dashboard' ), array( 'status' => 409 ) );
		}

		return rest_ensure_response( array( 'deleted' => true, 'previous' => $previous ) );
	}


	/**
	 * The term of a request, in the taxonomy of the request.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_Term|WP_Error
	 */
	private function find( WP_REST_Request $request ) {
		$term = get_term( (int) $request['id'], (string) $request['taxonomy'] );

		if ( ! $term instanceof WP_Term ) {
			return new WP_Error( 'rest_term_invalid', __( 'This term does not exist.', 'flexify-dashboard' ), array( 'status' => 404 ) );
		}

		return $term;
	}


	/**
	 * The fields of a request that were sent, as `wp_insert_term()` takes them.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return array
	 */
	private function term_args( WP_REST_Request $request ) {
		$args = array();

		foreach ( array( 'slug', 'description', 'parent' ) as $field ) {
			if ( $request->has_param( $field ) ) {
				$args[ $field ] = $request[ $field ];
			}
		}

		// A parent means nothing in a flat taxonomy; core would store it anyway.
		if ( isset( $args['parent'] ) && ! is_taxonomy_hierarchical( (string) $request['taxonomy'] ) ) {
			unset( $args['parent'] );
		}

		return $args;
	}


	/**
	 * An error of the term functions, as a refusal the form can show.
	 *
	 * @since 2.1.0
	 * @param WP_Error $error Error.
	 * @return WP_Error
	 */
	private function refused( WP_Error $error ) {
		// "A term with the name provided already exists" is about the name field.
		$fields = in_array( $error->get_error_code(), array( 'term_exists', 'empty_term_name', 'duplicate_term_slug' ), true ) ? array( 'name' => wp_strip_all_tags( $error->get_error_message() ) ) : array();

		return new WP_Error( $error->get_error_code(), wp_strip_all_tags( $error->get_error_message() ), array( 'status' => 422, 'fields' => $fields ) );
	}


	/**
	 * A term in the shape `wp/v2` answers one.
	 *
	 * @since 2.1.0
	 * @param WP_Term $term Term.
	 * @return array
	 */
	private function prepare( WP_Term $term ) {
		$link = get_term_link( $term );

		return array(
			'id'          => $term->term_id,
			'name'        => $term->name,
			'slug'        => $term->slug,
			'description' => $term->description,
			'parent'      => (int) $term->parent,
			'count'       => (int) $term->count,
			'link'        => is_wp_error( $link ) ? '' : $link,
			'taxonomy'    => $term->taxonomy,
		);
	}
}
