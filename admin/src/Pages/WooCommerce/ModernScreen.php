<?php

namespace MeuMouse\Flexify_Dashboard\Pages\WooCommerce;

use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;
use MeuMouse\Flexify_Dashboard\Pages\ModernScreen as BaseScreen;

use WP_Query;

defined('ABSPATH') || exit;

/**
 * Class ModernScreen
 *
 * Base class that replaces a native WooCommerce admin screen with the plugin app.
 * The native screen stays available with the `fd_classic=1` query argument.
 *
 * What is not about the store (capturing the native output, the mount point, the assets) lives in
 * the base screen every replaced wp-admin page shares.
 *
 * @since 3.0.0
 * @package MeuMouse\Flexify_Dashboard\Pages\WooCommerce
 * @author MeuMouse.com
 */
abstract class ModernScreen extends BaseScreen {

	/**
	 * Take over the current screen.
	 *
	 * @since 3.0.0
	 * @param bool $disable_main_query Whether to stop WordPress from querying posts.
	 * @return void
	 */
	protected function take_over( $disable_main_query = true ) {
		if ( $disable_main_query ) {
			add_filter( 'pre_get_posts', array( $this, 'modify_main_query' ) );
		}

		/*
		 * WooCommerce embeds its own header (title, activity panel) on the screens it "connects",
		 * printed on `in_admin_header` before the buffer below starts. Over this screen it was a
		 * second title bar and a second <h1>; disconnecting the page drops it and its scripts.
		 */
		add_filter( 'woocommerce_navigation_is_connected_page', '__return_false' );

		parent::take_over();
	}


	/**
	 * Stop the main list query (the app loads data through the REST API).
	 *
	 * @since 3.0.0
	 * @param WP_Query $query Query.
	 * @return WP_Query
	 */
	public function modify_main_query( $query ) {
		if ( $query instanceof WP_Query && $query->is_main_query() && is_admin() ) {
			$query->set( 'posts_per_page', 1 );
			$query->set( 'no_found_rows', true );
		}

		return $query;
	}


	/**
	 * Add body classes used by the admin shell.
	 *
	 * @since 3.0.0
	 * @param string $classes Body classes.
	 * @return string
	 */
	public function add_body_class( $classes ) {
		return parent::add_body_class( $classes ) . ' fd-woocommerce-page';
	}


	/**
	 * Enqueue the app assets and store data.
	 *
	 * @since 3.0.0
	 * @return void
	 */
	public function enqueue_assets() {
		wp_enqueue_media();

		parent::enqueue_assets();
	}


	/**
	 * Every store screen shares one script tag, which the store data is read from.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_script_id() {
		return 'fd-woocommerce-script';
	}


	/**
	 * The store data, on the script tag.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	protected function get_script_attributes() {
		return array(
			'woocommerce-data' => wp_json_encode( WooCommerce::get_js_data() ),
		);
	}
}
