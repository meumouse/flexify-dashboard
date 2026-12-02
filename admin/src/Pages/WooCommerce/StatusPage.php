<?php

namespace MeuMouse\Flexify_Dashboard\Pages\WooCommerce;

use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;

defined('ABSPATH') || exit;

/**
 * Class StatusPage
 *
 * Replaces WooCommerce → Status (`admin.php?page=wc-status`) with the status screen (Vue): the system
 * report, the tools, the logs and the scheduled actions. Tabs that extensions add stay on
 * WooCommerce's screen, and so does any request that posts or runs a native action.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages\WooCommerce
 * @author MeuMouse.com
 */
class StatusPage extends ModernScreen {

	/**
	 * Tabs the panel draws, with the route each opens.
	 *
	 * @since 2.1.0
	 * @var array
	 */
	const TABS = array(
		'status' => '/',
		'tools' => '/tools',
		'logs' => '/logs',
		'action-scheduler' => '/scheduled-actions',
	);

	/**
	 * The tab of this request.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private $tab = 'status';


	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'load-woocommerce_page_wc-status', array( $this, 'maybe_take_over' ), 20 );
	}


	/**
	 * Replace the status screen on the tabs the panel draws.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function maybe_take_over() {
		if ( $this->is_classic_requested() || ! WooCommerce::is_page_enabled( 'status' ) || ! current_user_can( 'manage_woocommerce' ) ) {
			return;
		}

		if ( isset( $_SERVER['REQUEST_METHOD'] ) && 'GET' !== $_SERVER['REQUEST_METHOD'] ) { // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
			return;
		}

		// phpcs:disable WordPress.Security.NonceVerification.Recommended
		$tab = isset( $_GET['tab'] ) ? sanitize_key( wp_unslash( $_GET['tab'] ) ) : 'status';

		// Native actions arrive as links on this page (run a tool, delete a log, act on an action).
		if ( ! isset( self::TABS[ $tab ] ) || isset( $_GET['action'] ) || isset( $_GET['_wpnonce'] ) || isset( $_GET['log_file'] ) || isset( $_GET['row_action'] ) ) {
			return;
		}
		// phpcs:enable

		$this->tab = $tab;
		$this->take_over( false );
		add_action( 'admin_enqueue_scripts', array( $this, 'remove_native_scripts' ), PHP_INT_MAX );
		add_action( 'admin_print_footer_scripts', array( $this, 'remove_native_scripts' ), 1 );
	}


	/**
	 * The status page's own scripts look for markup that is no longer there.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function remove_native_scripts() {
		$this->dequeue_with_dependents( array( 'wc-admin-system-status', defined( 'WC_ADMIN_APP' ) ? WC_ADMIN_APP : 'wc-admin-app' ) );
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_boot_json() {
		return array(
			'route' => self::TABS[ $this->tab ],
			'classic_url' => add_query_arg( array( 'page' => 'wc-status', 'tab' => $this->tab, 'fd_classic' => 1 ), admin_url( 'admin.php' ) ),
		);
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_entry() {
		return 'entries/store-status.ts';
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_stylesheet() {
		return 'store-status.css';
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_mount_id() {
		return 'fd-status-page';
	}
}
