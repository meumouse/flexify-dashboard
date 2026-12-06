<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use MeuMouse\Flexify_Dashboard\Integrations\SEO\Form;
use MeuMouse\Flexify_Dashboard\Integrations\SEO\Provider;
use MeuMouse\Flexify_Dashboard\Integrations\SEO\Providers;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined('ABSPATH') || exit;

/**
 * Class SEO
 *
 * What the site's SEO plugin stores for an object, as routes.
 *
 * Rank Math, Yoast SEO and All in One SEO each draw their fields in a box of the native editor,
 * with an application of their own. The panel's editors render no box, so the fields are asked
 * here in one shape for the three (`Integrations\SEO\Provider`):
 *
 * - `GET  seo/form`    which plugin, which parts of the form the user may edit, what is stored,
 *                      the templates of the object's kind, the stored scores and the preview;
 * - `POST seo/values`  stores values and answers the form as it is now;
 * - `POST seo/preview` the title and the description a search engine would show for what the
 *                      screen holds, with the plugin's variables resolved;
 * - `GET  seo/overview` how the published content stands: items by band of score, and how many
 *                      have no description of their own.
 *
 * Registered while an SEO plugin is loaded. One that is loaded and not doing its work (Rank Math
 * before its setup) still has the screens asking: the form then answers that there is no plugin,
 * which is cheaper to read than a route that is not there.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class SEO {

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
	 * Register the routes, only with an SEO plugin loaded.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_routes() {
		if ( ! Providers::loaded() ) {
			return;
		}

		$target = array(
			'object' => array(
				'type' => 'string',
				'required' => true,
				'enum' => Provider::OBJECTS,
			),
			'id' => array(
				'type' => 'integer',
				'default' => 0,
				'minimum' => 0,
			),
			// Read only for an object that does not exist yet; one that does says its own.
			'type' => array(
				'type' => 'string',
				'default' => '',
				'sanitize_callback' => 'sanitize_key',
			),
		);

		register_rest_route( self::NAMESPACE, '/seo/form', array(
			'methods' => WP_REST_Server::READABLE,
			'callback' => array( $this, 'get_form' ),
			'permission_callback' => array( $this, 'can_edit' ),
			'args' => $target,
		) );

		register_rest_route( self::NAMESPACE, '/seo/values', array(
			'methods' => WP_REST_Server::CREATABLE,
			'callback' => array( $this, 'save' ),
			'permission_callback' => array( $this, 'can_edit' ),
			'args' => $target + array(
				'values' => array(
					'type' => 'object',
					'required' => true,
				),
			),
		) );

		register_rest_route( self::NAMESPACE, '/seo/overview', array(
			'methods' => WP_REST_Server::READABLE,
			'callback' => array( $this, 'get_overview' ),
			'permission_callback' => array( $this, 'can_see_overview' ),
		) );

		register_rest_route( self::NAMESPACE, '/seo/preview', array(
			'methods' => WP_REST_Server::CREATABLE,
			'callback' => array( $this, 'get_preview' ),
			'permission_callback' => array( $this, 'can_edit' ),
			'args' => $target + array(
				'title' => array(
					'type' => 'string',
					'default' => '',
				),
				'description' => array(
					'type' => 'string',
					'default' => '',
				),
				'draft' => array(
					'type' => 'object',
					'default' => array(),
				),
			),
		) );
	}


	/**
	 * Whether the current user may see how the content stands: anyone who writes some of it.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	public function can_see_overview() {
		return current_user_can( 'edit_posts' );
	}


	/**
	 * How the published content stands with the SEO plugin.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response
	 */
	public function get_overview() {
		return rest_ensure_response( Form::overview() );
	}


	/**
	 * Whether the current user may edit the object the request is about.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return bool
	 */
	public function can_edit( WP_REST_Request $request ) {
		return Form::can_edit( (string) $request['object'], (int) $request['id'], (string) $request['type'] );
	}


	/**
	 * The form of an object.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_form( WP_REST_Request $request ) {
		return rest_ensure_response( Form::form( (string) $request['object'], (int) $request['id'], (string) $request['type'] ) );
	}


	/**
	 * Store values and answer the form as it is now.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function save( WP_REST_Request $request ) {
		$saved = Form::save( (string) $request['object'], (int) $request['id'], (array) $request['values'] );

		return is_wp_error( $saved ) ? $saved : $this->get_form( $request );
	}


	/**
	 * What a search engine would show for what the screen holds.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_preview( WP_REST_Request $request ) {
		return rest_ensure_response( Form::preview( (string) $request['object'], (int) $request['id'], (string) $request['type'], (string) $request['title'], (string) $request['description'], (array) $request['draft'] ) );
	}
}
