<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

defined('ABSPATH') || exit;

/**
 * Class Revisions
 *
 * Restoring a revision of a post.
 *
 * `wp/v2` lists and reads revisions but cannot restore one: copying the title and the content back
 * through the posts route would skip what `wp_restore_post_revision()` also restores (the meta a
 * plugin asked to be revisioned) and the hooks it fires.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class Revisions {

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
		$id = array(
			'type'              => 'integer',
			'required'          => true,
			'sanitize_callback' => function ( $value ) {
				return absint( $value );
			},
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/posts/(?P<id>\d+)/revisions/(?P<revision>\d+)/restore',
			array(
				'methods'             => 'POST',
				'callback'            => array( $this, 'restore' ),
				'permission_callback' => array( $this, 'permissions_check' ),
				'args'                => array(
					'id'       => $id,
					'revision' => $id,
				),
			)
		);
	}


	/**
	 * Whoever may edit the post may put it back to an earlier version.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error
	 */
	public function permissions_check( WP_REST_Request $request ) {
		if ( current_user_can( 'edit_post', (int) $request['id'] ) ) {
			return true;
		}

		return new WP_Error( 'rest_forbidden', __( 'You are not allowed to edit this content.', 'flexify-dashboard' ), array( 'status' => rest_authorization_required_code() ) );
	}


	/**
	 * Restore a revision.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function restore( WP_REST_Request $request ) {
		$post_id = (int) $request['id'];
		// `wp_get_post_revision()` takes its argument by reference: a variable, not an expression.
		$revision_id = (int) $request['revision'];
		$revision = wp_get_post_revision( $revision_id );

		// A revision id of another post must not rewrite this one.
		if ( ! $revision || (int) $revision->post_parent !== $post_id ) {
			return new WP_Error( 'rest_revision_invalid', __( 'This revision does not belong to this content.', 'flexify-dashboard' ), array( 'status' => 404 ) );
		}

		if ( ! wp_restore_post_revision( $revision->ID ) ) {
			return new WP_Error( 'rest_revision_not_restored', __( 'The revision could not be restored.', 'flexify-dashboard' ), array( 'status' => 500 ) );
		}

		return rest_ensure_response(
			array(
				'restored' => $revision->ID,
				'post'     => $post_id,
			)
		);
	}
}
