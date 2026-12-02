<?php

namespace MeuMouse\Flexify_Dashboard\Pages\WooCommerce;

use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;
use MeuMouse\Flexify_Dashboard\Utility\Scripts;

defined('ABSPATH') || exit;

/**
 * Class StoreNavigation
 *
 * Puts the store navigation above the store pages the panel does not draw — the ones extensions
 * add to the WooCommerce menus, and WooCommerce's own when they stay classic. The panel's screens
 * draw it themselves.
 *
 * Which pages are in a store menu is the Vue side's call, from the admin menu the page already
 * prints; here it only matters that the page sits under one of WooCommerce's menus.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages\WooCommerce
 * @author MeuMouse.com
 */
class StoreNavigation {

	/**
	 * Entry of the navigation.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const ENTRY = 'entries/store-nav.ts';


	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		// Not on `all_admin_notices`: the shell collects what is printed there as notices.
		add_action( 'in_admin_header', array( $this, 'print_mount' ), 100 );
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue' ), 100 );
		add_action( 'admin_footer', array( $this, 'print_script' ) );
	}


	/**
	 * Whether this page is a store page no panel screen replaced.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	private function applies() {
		global $parent_file;

		if ( ModernScreen::$taken_over || ! WooCommerce::is_active() || ! current_user_can( 'edit_shop_orders' ) && ! current_user_can( 'edit_products' ) ) {
			return false;
		}

		return is_string( $parent_file ) && 1 === preg_match( '/woocommerce|wc-|post_type=(product|shop_)/', $parent_file );
	}


	/**
	 * The mount point, at the top of `#wpcontent`, above the page.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function print_mount() {
		if ( $this->applies() ) {
			echo '<div id="fd-store-nav" style="margin: 16px 20px 0 2px"></div>';
		}
	}


	/**
	 * The navigation's stylesheet.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function enqueue() {
		if ( ! $this->applies() ) {
			return;
		}

		$style = Scripts::get_stylesheet_path( self::ENTRY );

		if ( ! $style ) {
			return;
		}

		$url = plugins_url( 'flexify-dashboard/app/dist/' ) . $style;

		wp_enqueue_style( 'flexify-dashboard-store-nav', $url, array(), FLEXIFY_DASHBOARD_VERSION );

		// Out of the layer WordPress's stylesheets go in, like every screen's own stylesheet.
		add_filter(
			'flexify-dashboard/style-layering/exclude',
			function ( $excluded ) use ( $url ) {
				$excluded[] = $url;

				return $excluded;
			}
		);
	}


	/**
	 * The navigation's module script, as the other screens print theirs.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function print_script() {
		$script = $this->applies() ? Scripts::get_base_script_path( self::ENTRY ) : '';

		if ( $script ) {
			wp_print_script_tag(
				array(
					'id' => 'fd-store-nav-script',
					'src' => plugins_url( 'flexify-dashboard/app/dist/' ) . $script,
					'type' => 'module',
				)
			);
		}
	}
}
