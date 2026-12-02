<?php

namespace MeuMouse\Flexify_Dashboard\Pages\WooCommerce;

use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\StoreSettings;
use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;

defined('ABSPATH') || exit;

/**
 * Class SettingsPage
 *
 * Replaces WooCommerce → Settings (`admin.php?page=wc-settings`) with the store settings screen
 * (Vue), section by section: a section the panel cannot draw stays on WooCommerce's screen.
 *
 * Saving goes through admin-ajax (`flexify_dashboard_wc_settings_save`) for the reason
 * `StoreSettings` gives: the tabs of many extensions only exist in an admin request.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages\WooCommerce
 * @author MeuMouse.com
 */
class SettingsPage extends ModernScreen {

	/**
	 * The view chosen for this request.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private $view = '';

	/**
	 * Tab and section of this request.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	private $location = array( 'general', '' );


	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		// After WooCommerce's own `settings_page_init`, which loads the pages and the current tab.
		add_action( 'load-woocommerce_page_wc-settings', array( $this, 'maybe_take_over' ), 20 );
		add_action( 'wp_ajax_flexify_dashboard_wc_settings_save', array( $this, 'handle_save' ) );
	}


	/**
	 * Replace the settings screen when the panel can draw the requested section.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function maybe_take_over() {
		if ( $this->is_classic_requested() || ! WooCommerce::is_page_enabled( 'settings' ) || ! current_user_can( 'manage_woocommerce' ) ) {
			return;
		}

		// The native form posts back to this same page; let WooCommerce handle it.
		if ( isset( $_SERVER['REQUEST_METHOD'] ) && 'GET' !== $_SERVER['REQUEST_METHOD'] ) { // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
			return;
		}

		// phpcs:disable WordPress.Security.NonceVerification.Recommended
		$tab = isset( $_GET['tab'] ) ? sanitize_title( wp_unslash( $_GET['tab'] ) ) : 'general';
		$section = isset( $_GET['section'] ) ? sanitize_title( wp_unslash( $_GET['section'] ) ) : '';
		// phpcs:enable

		$view = StoreSettings::get_view( $tab, $section );

		if ( '' === $view ) {
			return;
		}

		$this->view = $view;
		$this->location = array( $tab, $section );
		$this->take_over( false );

		// After WooCommerce (priority 15 for its app) and the extensions that hang on its scripts, and
		// again before the footer: the settings script is enqueued by the page output itself, which
		// still runs (into the discarded buffer).
		add_action( 'admin_enqueue_scripts', array( $this, 'remove_native_scripts' ), PHP_INT_MAX );
		add_action( 'admin_print_footer_scripts', array( $this, 'remove_native_scripts' ), 1 );
	}


	/**
	 * Take off the scripts that drive WooCommerce's settings form: they look for `#mainform`, which
	 * is no longer on the page.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function remove_native_scripts() {
		$this->dequeue_with_dependents( array( 'woocommerce_settings', defined( 'WC_ADMIN_APP' ) ? WC_ADMIN_APP : 'wc-admin-app' ) );
	}


	/**
	 * Save a section (admin-ajax).
	 *
	 * The body is JSON: `{ tab, section, values }`. The answer is the section as it is now, so the
	 * screen shows what was actually stored (WooCommerce sanitises, and extensions may refuse).
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function handle_save() {
		if ( ! check_ajax_referer( StoreSettings::NONCE, '_ajax_nonce', false ) ) {
			wp_send_json_error( array( 'message' => __( 'The page has expired. Reload it and try again.', 'flexify-dashboard' ) ), 403 );
		}

		if ( ! WooCommerce::is_active() || ! current_user_can( 'manage_woocommerce' ) ) {
			wp_send_json_error( array( 'message' => __( 'You are not allowed to change the store settings.', 'flexify-dashboard' ) ), 403 );
		}

		$body = json_decode( (string) file_get_contents( 'php://input' ), true );
		$body = is_array( $body ) ? $body : array();
		$tab = sanitize_title( (string) ( $body['tab'] ?? '' ) );
		$section = sanitize_title( (string) ( $body['section'] ?? '' ) );
		$values = is_array( $body['values'] ?? null ) ? $body['values'] : array();
		$view = StoreSettings::get_view( $tab, $section );

		if ( 'site-visibility' === $view ) {
			StoreSettings::save_site_visibility( $values );
			wp_send_json_success( StoreSettings::get_boot( $tab, $section, $view ) + array( 'errors' => array() ) );
		}

		if ( ! in_array( $view, StoreSettings::SCHEMA_VIEWS, true ) ) {
			wp_send_json_error( array( 'message' => __( 'This section is edited on the classic screen.', 'flexify-dashboard' ) ), 400 );
		}

		$result = StoreSettings::save( $tab, $section, $values );

		wp_send_json_success( StoreSettings::get_boot( $tab, $section, $view ) + $result );
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_boot_json() {
		return StoreSettings::get_boot( $this->location[0], $this->location[1], $this->view );
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_entry() {
		return 'entries/store-settings.ts';
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_stylesheet() {
		return 'store-settings.css';
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_mount_id() {
		return 'fd-store-settings-page';
	}
}
