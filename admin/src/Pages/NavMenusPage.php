<?php

namespace MeuMouse\Flexify_Dashboard\Pages;

use MeuMouse\Flexify_Dashboard\Options\Settings;

defined('ABSPATH') || exit;

/**
 * Class NavMenusPage
 *
 * Replaces Appearance → Menus (`nav-menus.php`), the editor of the navigation menus of a classic
 * theme. Menus, their items and the theme's locations are read and written through `wp/v2/menus`,
 * `wp/v2/menu-items` and `wp/v2/menu-locations`; nothing here needs a route of the panel.
 *
 * WordPress only has this screen for themes that register menus or widgets; a block theme edits its
 * navigation in the site editor, and this screen does not exist for it either.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages
 * @author MeuMouse.com
 */
class NavMenusPage extends ModernScreen {

	/**
	 * Option that turns the screen on.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	public const OPTION = 'use_modern_nav_menus';


	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'load-nav-menus.php', array( $this, 'maybe_take_over' ) );
	}


	/**
	 * Take over the screen, on a plain visit.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function maybe_take_over() {
		if ( self::is_classic_requested() || false === Settings::get_setting( self::OPTION, true ) || ! current_user_can( 'edit_theme_options' ) ) {
			return;
		}

		if ( ! current_theme_supports( 'menus' ) && ! current_theme_supports( 'widgets' ) ) {
			return;
		}

		if ( isset( $_SERVER['REQUEST_METHOD'] ) && 'GET' !== $_SERVER['REQUEST_METHOD'] ) { // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
			return;
		}

		// phpcs:disable WordPress.Security.NonceVerification.Recommended
		// WordPress's own links to this screen say `edit` (a menu) or `locations`; anything else is an
		// action of the native screen, with its nonce.
		$action = isset( $_GET['action'] ) ? sanitize_key( wp_unslash( $_GET['action'] ) ) : '';
		// phpcs:enable

		if ( ! in_array( $action, array( '', 'edit', 'locations' ), true ) ) {
			return;
		}

		$this->take_over();
	}


	/**
	 * What the address asks the screen to open on.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	protected function get_boot_json() {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended
		return array(
			// The menu a link of WordPress names (`?menu=3`), or 0 for the first one.
			'menu'      => isset( $_GET['menu'] ) ? absint( $_GET['menu'] ) : 0,
			'locations' => isset( $_GET['action'] ) && 'locations' === $_GET['action'],
		);
		// phpcs:enable
	}


	/**
	 * Vite entry file.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_entry() {
		return 'entries/nav-menus.ts';
	}


	/**
	 * Stylesheet used when the manifest names none.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_stylesheet() {
		return 'nav-menus.css';
	}


	/**
	 * Mount element ID.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_mount_id() {
		return 'fd-nav-menus-page';
	}
}
