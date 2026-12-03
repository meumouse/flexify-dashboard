<?php

namespace MeuMouse\Flexify_Dashboard\Pages\WooCommerce;

use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\Subscriptions;
use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;

defined('ABSPATH') || exit;

/**
 * Class AnalyticsPage
 *
 * Replaces WooCommerce → Analytics (`admin.php?page=wc-admin&path=/analytics/…`) with the analytics
 * screen (Vue), and sends the legacy reports (`page=wc-reports`) there, as WooCommerce itself
 * suggests since Analytics replaced them.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages\WooCommerce
 * @author MeuMouse.com
 */
class AnalyticsPage extends WooAdminScreen {

	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		parent::__construct();

		add_action( 'load-woocommerce_page_wc-reports', array( $this, 'redirect_legacy_reports' ) );
	}


	/**
	 * The legacy report tabs WooCommerce itself draws, the ones Analytics replaced.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const CORE_REPORT_TABS = array( 'orders', 'customers', 'stock', 'taxes' );


	/**
	 * Send the legacy reports to Analytics, when Analytics is on.
	 *
	 * Only WooCommerce's own tabs: extensions add theirs to the same page (Subscriptions keeps every
	 * report it has there), and Analytics has nothing to show in their place.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function redirect_legacy_reports() {
		if ( $this->is_classic_requested() || ! WooCommerce::is_page_enabled( 'analytics' ) || empty( WooCommerce::get_enabled_features()['analytics'] ) ) {
			return;
		}

		$tab = isset( $_GET['tab'] ) ? sanitize_key( wp_unslash( $_GET['tab'] ) ) : 'orders'; // phpcs:ignore WordPress.Security.NonceVerification.Recommended

		// Subscriptions keeps all its reports on this page; the panel has them in Analytics.
		if ( 'subscriptions' === $tab && Subscriptions::is_active() ) {
			wp_safe_redirect( admin_url( 'admin.php?page=wc-admin&path=/analytics/overview' ) . '#/subscriptions' );
			exit;
		}

		if ( ! in_array( $tab, self::CORE_REPORT_TABS, true ) ) {
			return;
		}

		wp_safe_redirect( admin_url( 'admin.php?page=wc-admin&path=/analytics/overview' ) );
		exit;
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_paths() {
		return array( '/analytics*' );
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_page_key() {
		return 'analytics';
	}


	/**
	 * The Analytics page asked for, so the screen opens on it: `/analytics/revenue` → the revenue
	 * report.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	protected function get_boot_json() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$path = isset( $_GET['path'] ) ? sanitize_text_field( wp_unslash( $_GET['path'] ) ) : '/analytics/overview';

		return array(
			'path' => $path,
			'customers_url' => admin_url( 'admin.php?page=wc-admin&path=/customers' ),
			'stock_url' => admin_url( 'edit.php?post_type=product#/stock' ),
		);
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_entry() {
		return 'entries/store-analytics.ts';
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_stylesheet() {
		return 'store-analytics.css';
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_mount_id() {
		return 'fd-analytics-page';
	}
}
