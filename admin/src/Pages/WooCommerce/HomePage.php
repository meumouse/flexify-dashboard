<?php

namespace MeuMouse\Flexify_Dashboard\Pages\WooCommerce;

use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;

defined('ABSPATH') || exit;

/**
 * Class HomePage
 *
 * Replaces WooCommerce's home (`admin.php?page=wc-admin`), Marketing (`path=/marketing`) and
 * Extensions (`path=/extensions`, and the older `page=wc-addons`) with the store home screen (Vue).
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages\WooCommerce
 * @author MeuMouse.com
 */
class HomePage extends WooAdminScreen {

	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		parent::__construct();

		add_action( 'load-woocommerce_page_wc-addons', array( $this, 'redirect_addons' ) );
	}


	/**
	 * Send the older extensions page to the extensions view.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function redirect_addons() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- the section links of the old page carry their own state.
		if ( $this->is_classic_requested() || ! WooCommerce::is_page_enabled( 'home' ) || ! current_user_can( 'manage_woocommerce' ) || isset( $_GET['section'] ) ) {
			return;
		}

		wp_safe_redirect( admin_url( 'admin.php?page=wc-admin&path=/extensions' ) );
		exit;
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_paths() {
		return array( '/', '/marketing*', '/extensions*' );
	}


	/**
	 * The home path, except for the onboarding task links (`page=wc-admin&task=…`): they open a task
	 * inside WooCommerce's app, which only it can draw.
	 *
	 * @since 2.1.0
	 * @param string $path The requested path.
	 * @return bool
	 */
	public function claims( $path ) {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		if ( '/' === $path && isset( $_GET['task'] ) ) {
			return false;
		}

		return parent::claims( $path );
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_page_key() {
		return 'home';
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_capability() {
		return 'manage_woocommerce';
	}


	/**
	 * The page asked for, and what the extensions view compares the catalog with.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	protected function get_boot_json() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$path = isset( $_GET['path'] ) ? sanitize_text_field( wp_unslash( $_GET['path'] ) ) : '/';

		if ( ! function_exists( 'get_plugins' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}

		$installed = array();

		foreach ( array_keys( get_plugins() ) as $file ) {
			$installed[] = dirname( $file );
		}

		return array(
			'path' => $path,
			'installed' => array_values( array_unique( array_filter( $installed, fn( $slug ) => '.' !== $slug ) ) ),
			'country' => WC()->countries ? WC()->countries->get_base_country() : '',
			'locale' => get_user_locale(),
			'plugin_install_url' => admin_url( 'plugin-install.php' ),
		);
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_entry() {
		return 'entries/store-home.ts';
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_stylesheet() {
		return 'store-home.css';
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_mount_id() {
		return 'fd-store-home-page';
	}
}
