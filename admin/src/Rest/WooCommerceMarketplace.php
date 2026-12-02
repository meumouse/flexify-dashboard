<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined('ABSPATH') || exit;

/**
 * Class WooCommerceMarketplace
 *
 * The WooCommerce.com extensions catalog for the extensions view, read on the server from the same
 * public API WooCommerce's own extensions screen calls from the browser, and cached for an hour. It
 * sends what that screen sends — the search, the category, the store's country and language — and
 * nothing about the site or the person.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class WooCommerceMarketplace {

	/**
	 * Base of the catalog API.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const API = 'https://woocommerce.com/wp-json/wccom-extensions/1.0/';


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
	 * Register the routes, only with WooCommerce active.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_routes() {
		if ( ! WooCommerce::is_active() ) {
			return;
		}

		register_rest_route( 'flexify-dashboard/v1', '/woocommerce/marketplace/categories', array(
			'methods' => WP_REST_Server::READABLE,
			'callback' => array( $this, 'get_categories' ),
			'permission_callback' => array( $this, 'can_manage' ),
		) );

		register_rest_route( 'flexify-dashboard/v1', '/woocommerce/marketplace/search', array(
			'methods' => WP_REST_Server::READABLE,
			'callback' => array( $this, 'search' ),
			'permission_callback' => array( $this, 'can_manage' ),
			'args' => array(
				'term' => array( 'type' => 'string', 'sanitize_callback' => 'sanitize_text_field' ),
				'category' => array( 'type' => 'string', 'sanitize_callback' => 'sanitize_key' ),
				'page' => array( 'type' => 'integer', 'default' => 1, 'minimum' => 1 ),
			),
		) );
	}


	/**
	 * Who manages the store, as on WooCommerce's screen.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	public function can_manage() {
		return current_user_can( 'manage_woocommerce' );
	}


	/**
	 * The catalog categories.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_categories() {
		$data = $this->fetch( 'categories', array( 'locale' => get_user_locale() ) );

		return is_wp_error( $data ) ? $data : new WP_REST_Response( $data );
	}


	/**
	 * A page of extensions for a search or a category.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function search( WP_REST_Request $request ) {
		$category = (string) $request['category'];
		$args = array(
			'term' => (string) $request['term'],
			'category' => '' === $category ? '_all' : $category,
			'page' => (int) $request['page'],
			'per_page' => 24,
			'country' => WC()->countries ? WC()->countries->get_base_country() : '',
			'locale' => get_user_locale(),
		);
		$data = $this->fetch( 'search', $args );

		if ( is_wp_error( $data ) ) {
			return $data;
		}

		$products = array();

		foreach ( (array) ( $data['products'] ?? array() ) as $product ) {
			$products[] = array(
				'id' => (string) ( $product['id'] ?? '' ),
				'slug' => sanitize_title( (string) ( $product['slug'] ?? '' ) ),
				'title' => wp_strip_all_tags( (string) ( $product['title'] ?? '' ) ),
				'excerpt' => wp_strip_all_tags( (string) ( $product['excerpt'] ?? '' ) ),
				'link' => esc_url_raw( (string) ( $product['link'] ?? '' ) ),
				'icon' => esc_url_raw( (string) ( $product['icon'] ?? '' ) ),
				'price' => html_entity_decode( wp_strip_all_tags( (string) ( $product['price'] ?? '' ) ), ENT_QUOTES, 'UTF-8' ),
				'rating' => isset( $product['rating'] ) ? (float) $product['rating'] : null,
				'reviews_count' => (int) ( $product['reviews_count'] ?? 0 ),
				'vendor' => wp_strip_all_tags( (string) ( $product['vendor_name'] ?? '' ) ),
			);
		}

		$response = new WP_REST_Response( $products );
		$response->header( 'X-WP-TotalPages', (int) ( $data['total_pages'] ?? 1 ) );
		$response->header( 'X-WP-Total', (int) ( $data['total_products'] ?? count( $products ) ) );

		return $response;
	}


	/**
	 * A catalog request, cached for an hour.
	 *
	 * @since 2.1.0
	 * @param string $endpoint `search` or `categories`.
	 * @param array  $args Query arguments.
	 * @return array|WP_Error
	 */
	private function fetch( $endpoint, array $args ) {
		$url = add_query_arg( array_map( 'rawurlencode', $args ), self::API . $endpoint );
		$key = 'fd_wccom_' . md5( $url );
		$cached = get_transient( $key );

		if ( is_array( $cached ) ) {
			return $cached;
		}

		$response = wp_safe_remote_get( $url, array( 'timeout' => 15 ) );

		if ( is_wp_error( $response ) || 200 !== wp_remote_retrieve_response_code( $response ) ) {
			return new WP_Error( 'flexify_dashboard_marketplace_unreachable', __( 'The WooCommerce.com catalog could not be reached. Try again in a moment.', 'flexify-dashboard' ), array( 'status' => 502 ) );
		}

		$data = json_decode( wp_remote_retrieve_body( $response ), true );

		if ( ! is_array( $data ) ) {
			return new WP_Error( 'flexify_dashboard_marketplace_unreachable', __( 'The WooCommerce.com catalog could not be reached. Try again in a moment.', 'flexify-dashboard' ), array( 'status' => 502 ) );
		}

		set_transient( $key, $data, HOUR_IN_SECONDS );

		return $data;
	}
}
