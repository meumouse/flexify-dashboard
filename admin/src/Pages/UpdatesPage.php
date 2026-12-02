<?php

namespace MeuMouse\Flexify_Dashboard\Pages;

use MeuMouse\Flexify_Dashboard\Options\Settings;

defined('ABSPATH') || exit;

/**
 * Class UpdatesPage
 *
 * Replaces Dashboard → Updates (`update-core.php`). Everything it shows comes from the `updates`
 * routes; a link of the native screen that runs an update (it carries `action` and a nonce) keeps
 * the native screen.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages
 * @author MeuMouse.com
 */
class UpdatesPage extends ModernScreen {

	/**
	 * Option that turns the screen on.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	public const OPTION = 'use_modern_updates';


	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'load-update-core.php', array( $this, 'maybe_take_over' ) );
	}


	/**
	 * Take over the screen, on a plain visit.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function maybe_take_over() {
		if ( self::is_classic_requested() || false === Settings::get_setting( self::OPTION, true ) || is_multisite() ) {
			return;
		}

		if ( isset( $_SERVER['REQUEST_METHOD'] ) && 'GET' !== $_SERVER['REQUEST_METHOD'] ) { // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
			return;
		}

		if ( isset( $_GET['action'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			return;
		}

		$this->take_over();
	}


	/**
	 * Vite entry file.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_entry() {
		return 'entries/updates.ts';
	}


	/**
	 * Stylesheet used when the manifest names none.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_stylesheet() {
		return 'updates.css';
	}


	/**
	 * Mount element ID.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_mount_id() {
		return 'fd-updates-page';
	}
}
