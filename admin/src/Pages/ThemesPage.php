<?php

namespace MeuMouse\Flexify_Dashboard\Pages;

use MeuMouse\Flexify_Dashboard\Options\Settings;

defined('ABSPATH') || exit;

/**
 * Class ThemesPage
 *
 * Replaces Appearance → Themes (`themes.php`) and sends "Add theme" (`theme-install.php`) to the
 * same screen. Everything it shows comes from the `themes` routes of the panel.
 *
 * The editors of the appearance — the site editor, the Customizer, widgets, fonts — stay native:
 * this screen links to them.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages
 * @author MeuMouse.com
 */
class ThemesPage extends ModernScreen {

	/**
	 * Option that turns the screen on.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	public const OPTION = 'use_modern_themes';


	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'load-themes.php', array( $this, 'maybe_take_over' ) );
		add_action( 'load-theme-install.php', array( $this, 'maybe_redirect_install' ) );
	}


	/**
	 * Whether this request is a plain visit the screen may answer.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	private function claims() {
		if ( self::is_classic_requested() || false === Settings::get_setting( self::OPTION, true ) || ! current_user_can( 'switch_themes' ) ) {
			return false;
		}

		if ( isset( $_SERVER['REQUEST_METHOD'] ) && 'GET' !== $_SERVER['REQUEST_METHOD'] ) { // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
			return false;
		}

		// An activate or delete link of the native screen (it carries a nonce), or a plugin's page under Appearance.
		return ! isset( $_GET['action'] ) && ! isset( $_GET['page'] ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
	}


	/**
	 * Take over the themes screen.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function maybe_take_over() {
		if ( $this->claims() ) {
			$this->take_over();
		}
	}


	/**
	 * Send "Add theme" to the search inside the themes screen.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function maybe_redirect_install() {
		if ( ! $this->claims() || ! current_user_can( 'install_themes' ) || is_multisite() ) {
			return;
		}

		wp_safe_redirect( admin_url( 'themes.php' ) . '#/add' );
		exit;
	}


	/**
	 * Core's script for the native theme browser looks for its templates.
	 *
	 * @since 2.1.0
	 * @return string[]
	 */
	protected function get_native_scripts() {
		return array( 'theme' );
	}


	/**
	 * Vite entry file.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_entry() {
		return 'entries/themes.ts';
	}


	/**
	 * Stylesheet used when the manifest names none.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_stylesheet() {
		return 'themes.css';
	}


	/**
	 * Mount element ID.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_mount_id() {
		return 'fd-themes-page';
	}
}
