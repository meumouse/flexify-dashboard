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
			'reports' => (object) self::get_report_extensions(),
		);
	}


	/**
	 * What extensions add to the reports: totals above the chart and columns of the table.
	 *
	 * The React app of WooCommerce, where extensions register these with `@wordpress/hooks`, is not
	 * on this screen. The data side is unchanged: the extension still puts its values in the
	 * `wc-analytics` answer with WooCommerce's filters, and names here where each one is.
	 *
	 *     add_filter( 'flexify-dashboard/woocommerce/analytics-reports', function ( $reports ) {
	 *         $reports['orders']['metrics'][] = array( 'key' => 'my_total', 'label' => 'My total', 'format' => 'currency' );
	 *         $reports['orders']['columns'][] = array( 'key' => 'extended_info.my_value', 'label' => 'My value', 'format' => 'text' );
	 *
	 *         return $reports;
	 *     } );
	 *
	 * @since 2.1.0
	 * @return array Report key => `metrics` and `columns`, each a list of `key`, `label`, `format`.
	 */
	private static function get_report_extensions() {
		/**
		 * The totals and columns extensions add to the Analytics reports.
		 *
		 * @since 2.1.0
		 * @param array $reports Report key (`revenue`, `orders`, `products`…) => `metrics` and `columns`.
		 */
		$declared = apply_filters( 'flexify-dashboard/woocommerce/analytics-reports', array() ); // phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		$reports = array();

		foreach ( is_array( $declared ) ? $declared : array() as $key => $report ) {
			$entry = array();

			foreach ( array( 'metrics', 'columns' ) as $part ) {
				foreach ( (array) ( $report[ $part ] ?? array() ) as $item ) {
					if ( ! is_array( $item ) || empty( $item['key'] ) || empty( $item['label'] ) ) {
						continue;
					}

					$entry[ $part ][] = array(
						'key' => sanitize_text_field( (string) $item['key'] ),
						'label' => wp_strip_all_tags( (string) $item['label'] ),
						'format' => sanitize_key( (string) ( $item['format'] ?? 'text' ) ),
					);
				}
			}

			if ( $entry ) {
				$reports[ sanitize_key( (string) $key ) ] = $entry;
			}
		}

		return $reports;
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
