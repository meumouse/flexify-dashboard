<?php

namespace MeuMouse\Flexify_Dashboard\Pages;

use MeuMouse\Flexify_Dashboard\Options\Settings;
use MeuMouse\Flexify_Dashboard\Rest\Connectors;

defined('ABSPATH') || exit;

/**
 * Class ConnectorsPage
 *
 * Replaces Settings → Connectors (WordPress 7.0): the AI providers and the other external services
 * plugins registered, each with its plugin and its credentials.
 *
 * The native screen is a React app of core's. A plugin can give its connector an interface of its
 * own there (`registerConnector()` with a `render`), which is JavaScript this screen cannot host:
 * such a connector is listed here with what the registry says about it, and the native screen stays
 * one argument away for the rest.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages
 * @author MeuMouse.com
 */
class ConnectorsPage extends ModernScreen {

	/**
	 * Option that turns the screen on.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	public const OPTION = 'use_modern_connectors';


	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'load-options-connectors.php', array( $this, 'maybe_take_over' ) );
	}


	/**
	 * Take over the screen.
	 *
	 * Who may not manage options, and a WordPress without the AI client, are left to the native
	 * file, which stops with its own message right after this hook.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function maybe_take_over() {
		if ( self::is_classic_requested() || false === Settings::get_setting( self::OPTION, true ) || ! current_user_can( 'manage_options' ) || ! Connectors::is_available() ) {
			return;
		}

		// Core's app for this screen: scripts, styles and requests made ahead for an element that
		// will not be on the page.
		remove_action( 'admin_enqueue_scripts', 'wp_options_connectors_wp_admin_enqueue_scripts' );

		$this->take_over();
	}


	/**
	 * The connectors, for the first paint.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	protected function get_boot_json() {
		return Connectors::get_data();
	}


	/**
	 * Vite entry file.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_entry() {
		return 'entries/connectors.ts';
	}


	/**
	 * Stylesheet used when the manifest names none.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_stylesheet() {
		return 'connectors.css';
	}


	/**
	 * Mount element ID.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_mount_id() {
		return 'fd-connectors-page';
	}
}
