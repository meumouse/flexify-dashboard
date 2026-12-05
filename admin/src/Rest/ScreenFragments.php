<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;

use WC_Order;

defined('ABSPATH') || exit;

/**
 * Class ScreenFragments
 *
 * What other plugins print, for reading, in the middle of a native screen: a block under an order's
 * billing address, a row in its totals, a line under a plugin in the plugins list, a card in Tools,
 * a tab in WooCommerce's status or in Site Health, a classic dashboard widget.
 *
 * Those are `do_action` calls inside PHP templates the plugin's own screens do not render. Here each
 * one is fired inside a buffer, its output is cut down to formatting, links, images and tables
 * (`Fragment::clean`), and the result travels as JSON to a slot the screen reserves for it.
 *
 * It is an admin page that answers JSON, not a REST route, for the reason `ListExtensions` gives:
 * plugins register these hooks behind `is_admin()`.
 *
 * `GET admin.php?page=flexify-dashboard-fragments&region=order&id=12&_wpnonce=<wp_rest nonce>`
 * answers `slots` (slot name → HTML, only the ones something was printed in) and, for the regions
 * that have them, `tabs` (`id`, `label`) other plugins added.
 *
 * A fragment is for reading: a control inside it would have no script to answer it, so buttons,
 * fields and scripts are dropped. What edits is described as fields (`ObjectFields`).
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class ScreenFragments {

	/**
	 * Hidden page slug.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const PAGE_SLUG = 'flexify-dashboard-fragments';

	/**
	 * Dashboard widgets of WordPress and WooCommerce, which the panel has its own cards for.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const CORE_WIDGETS = array(
		'dashboard_right_now',
		'dashboard_activity',
		'dashboard_quick_press',
		'dashboard_primary',
		'dashboard_site_health',
		'dashboard_php_nag',
		'dashboard_browser_nag',
		'network_dashboard_right_now',
		'woocommerce_dashboard_status',
		'woocommerce_dashboard_recent_reviews',
		'woocommerce_network_orders',
		'wc_admin_dashboard_setup',
	);

	/**
	 * Tabs of WooCommerce's status screen the panel draws itself.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const STATUS_TABS = array( 'status', 'tools', 'logs', 'action-scheduler', 'connect' );

	/**
	 * Tabs of Site Health the panel draws itself.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const HEALTH_TABS = array( '', 'debug' );


	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'admin_menu', array( $this, 'register_hidden_page' ) );
	}


	/**
	 * Register the hidden admin page.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_hidden_page() {
		// Each region checks its own capability: the page itself is for anyone signed in.
		$hook = add_submenu_page( '', 'Screen fragments', 'Screen fragments', 'read', self::PAGE_SLUG, '__return_null' );

		// `load-{$hook}` fires before admin-header.php prints anything: answering there sends JSON alone.
		if ( $hook ) {
			add_action( "load-{$hook}", array( $this, 'send' ) );
		}
	}


	/**
	 * Answer with what plugins print in the requested region.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function send() {
		$nonce = isset( $_GET['_wpnonce'] ) ? sanitize_text_field( wp_unslash( $_GET['_wpnonce'] ) ) : '';

		if ( ! wp_verify_nonce( $nonce, 'wp_rest' ) ) {
			wp_send_json_error( null, 403 );
		}

		$region = isset( $_GET['region'] ) ? sanitize_key( wp_unslash( $_GET['region'] ) ) : '';
		$id = isset( $_GET['id'] ) ? absint( wp_unslash( $_GET['id'] ) ) : 0;
		$tab = isset( $_GET['tab'] ) ? sanitize_key( wp_unslash( $_GET['tab'] ) ) : '';

		// Whatever a callback prints outside a slot would arrive glued to the front of the JSON.
		ob_start();

		$answer = $this->read( $region, $id, $tab );

		ob_end_clean();

		if ( null === $answer ) {
			wp_send_json_error( null, 403 );
		}

		wp_send_json(
			array(
				// An object even when empty: an empty PHP array would be a JSON list.
				'slots' => (object) array_filter( $answer['slots'] ?? array(), 'strlen' ),
				'tabs' => array_values( $answer['tabs'] ?? array() ),
			)
		);
	}


	/**
	 * The fragments of a region.
	 *
	 * @since 2.1.0
	 * @param string $region Region name.
	 * @param int    $id Object the region is about, for the ones that have one.
	 * @param string $tab Tab asked for, for the regions with tabs.
	 * @return array|null `slots` and `tabs`; null when the region does not exist or is not for this user.
	 */
	private function read( $region, $id, $tab ) {
		switch ( $region ) {
			case 'order':
				return $this->read_order( $id );

			case 'plugins':
				return current_user_can( 'activate_plugins' ) ? $this->read_plugins() : null;

			case 'tools':
				return current_user_can( 'edit_posts' ) ? $this->read_actions( 'tools', array( 'tool_box' => array( 'tool_box' ) ) ) : null;

			case 'updates':
				return current_user_can( 'update_core' ) ? $this->read_actions( 'update-core', array( 'preamble' => array( 'core_upgrade_preamble' ) ) ) : null;

			case 'woo-status':
				return WooCommerce::is_active() && current_user_can( 'manage_woocommerce' ) ? $this->read_woo_status( $tab ) : null;

			case 'site-health':
				return current_user_can( 'view_site_health_checks' ) ? $this->read_site_health( $tab ) : null;

			case 'dashboard':
				return current_user_can( 'read' ) ? $this->read_dashboard() : null;
		}

		return null;
	}


	/**
	 * Fire a set of actions that take no argument, one slot each.
	 *
	 * @since 2.1.0
	 * @param string $screen Id of the native screen.
	 * @param array  $slots Slot name → list of action names.
	 * @return array
	 */
	private function read_actions( $screen, array $slots ) {
		set_current_screen( $screen );

		$answer = array();

		foreach ( $slots as $slot => $actions ) {
			$answer[ $slot ] = Fragment::capture(
				function () use ( $actions ) {
					foreach ( $actions as $action ) {
						do_action( $action ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.DynamicHooknameFound
					}
				}
			);
		}

		return array( 'slots' => $answer );
	}


	/**
	 * What extensions print around an order or a subscription, in the native edit screen.
	 *
	 * @since 2.1.0
	 * @param int $id Order id.
	 * @return array|null
	 */
	private function read_order( $id ) {
		$order = WooCommerce::is_active() ? wc_get_order( $id ) : null;

		if ( ! $order instanceof WC_Order || ! current_user_can( 'edit_shop_order', $id ) ) {
			return null;
		}

		$type = $order->get_type();
		$hpos = WooCommerce::is_hpos_enabled();

		// Callbacks check the screen, and read the order from the globals of the native one.
		set_current_screen( ! $hpos ? $type : ( 'shop_order' === $type ? 'woocommerce_page_wc-orders' : "woocommerce_page_wc-orders--{$type}" ) );

		$GLOBALS['theorder'] = $order;
		$GLOBALS['post'] = get_post( $id ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited

		$slots = array();

		// Hooks that receive the order.
		foreach ( array( 'header_right', 'after_order_details', 'after_billing_address', 'after_shipping_address', 'after_payment_info' ) as $name ) {
			/** These actions are documented in woocommerce/includes/admin/meta-boxes/class-wc-meta-box-order-data.php */
			$slots[ $name ] = Fragment::capture( fn() => do_action( "woocommerce_admin_order_data_{$name}", $order ) );
		}

		// Hooks that receive the order's id.
		foreach ( array( 'items_after_line_items', 'items_after_fees', 'items_after_shipping', 'items_after_refunds', 'totals_after_discount', 'totals_after_shipping', 'totals_after_tax', 'totals_after_total', 'totals_after_refunded' ) as $name ) {
			/** These actions are documented in woocommerce/includes/admin/meta-boxes/views/html-order-items.php */
			$slots[ $name ] = Fragment::capture( fn() => do_action( "woocommerce_admin_order_{$name}", $id ) );
		}

		foreach ( array( 'actions_start', 'actions_end' ) as $name ) {
			/** These actions are documented in woocommerce/includes/admin/meta-boxes/class-wc-meta-box-order-actions.php */
			$slots[ $name ] = Fragment::capture( fn() => do_action( "woocommerce_order_{$name}", $id ) );
		}

		foreach ( $order->get_items( array( 'line_item', 'shipping' ) ) as $item_id => $item ) {
			$product = is_callable( array( $item, 'get_product' ) ) ? $item->get_product() : null;
			$product = $product ? $product : null;

			/** These actions are documented in woocommerce/includes/admin/meta-boxes/views/html-order-item.php */
			$slots[ "item_{$item_id}_before" ] = Fragment::capture( fn() => do_action( 'woocommerce_before_order_itemmeta', $item_id, $item, $product ) );
			$slots[ "item_{$item_id}_after" ] = Fragment::capture( fn() => do_action( 'woocommerce_after_order_itemmeta', $item_id, $item, $product ) );
		}

		foreach ( $order->get_items( 'fee' ) as $item_id => $item ) {
			/** This action is documented in woocommerce/includes/admin/meta-boxes/views/html-order-fee.php */
			$slots[ "item_{$item_id}_after" ] = Fragment::capture( fn() => do_action( 'woocommerce_after_order_fee_item_name', $item_id, $item, null ) );
		}

		return array( 'slots' => $slots );
	}


	/**
	 * The row plugins print under a plugin in the plugins list, and what they add to the notice of
	 * an update of theirs.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	private function read_plugins() {
		if ( ! function_exists( 'get_plugins' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}

		set_current_screen( 'plugins' );

		$updates = get_site_transient( 'update_plugins' );
		$slots = array();

		foreach ( get_plugins() as $file => $data ) {
			$status = is_plugin_active( $file ) ? 'active' : 'inactive';

			$slots[ "row:{$file}" ] = Fragment::capture(
				function () use ( $file, $data, $status ) {
					/** These actions are documented in wp-admin/includes/class-wp-plugins-list-table.php */
					do_action( 'after_plugin_row', $file, $data, $status );
					do_action( "after_plugin_row_{$file}", $file, $data, $status ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.DynamicHooknameFound
				}
			);

			$response = isset( $updates->response[ $file ] ) ? $updates->response[ $file ] : null;

			if ( $response ) {
				/** This action is documented in wp-admin/includes/update.php */
				$slots[ "update:{$file}" ] = Fragment::capture( fn() => do_action( "in_plugin_update_message-{$file}", $data, $response ) ); // phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores,WordPress.NamingConventions.PrefixAllGlobals.DynamicHooknameFound
			}
		}

		return array( 'slots' => $slots );
	}


	/**
	 * The sections extensions add to WooCommerce's system report, and the tabs they add to its
	 * status screen. The content of a tab is answered when the tab is asked for.
	 *
	 * @since 2.1.0
	 * @param string $tab Tab asked for.
	 * @return array
	 */
	private function read_woo_status( $tab ) {
		set_current_screen( 'woocommerce_page_wc-status' );

		/** This filter is documented in woocommerce/includes/admin/views/html-admin-page-status.php */
		$all = (array) apply_filters( 'woocommerce_admin_status_tabs', array_fill_keys( self::STATUS_TABS, '' ) );
		$tabs = $this->extra_tabs( $all, self::STATUS_TABS );
		$slots = array();

		if ( '' === $tab ) {
			/** This action is documented in woocommerce/includes/admin/views/html-admin-page-status-report.php */
			$slots['report'] = Fragment::capture( fn() => do_action( 'woocommerce_system_status_report', null ) );
		} elseif ( in_array( $tab, array_column( $tabs, 'id' ), true ) ) {
			/** This action is documented in woocommerce/includes/admin/views/html-admin-page-status.php */
			$slots['tab'] = Fragment::capture( fn() => do_action( 'woocommerce_admin_status_content_' . $tab ) ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.DynamicHooknameFound
		}

		return array(
			'slots' => $slots,
			'tabs' => $tabs,
		);
	}


	/**
	 * The tabs plugins add to Site Health, and the content of the one asked for.
	 *
	 * @since 2.1.0
	 * @param string $tab Tab asked for.
	 * @return array
	 */
	private function read_site_health( $tab ) {
		set_current_screen( 'site-health' );

		/** This filter is documented in wp-admin/site-health.php */
		$all = (array) apply_filters( 'site_health_navigation_tabs', array_fill_keys( self::HEALTH_TABS, '' ) );
		$tabs = $this->extra_tabs( $all, self::HEALTH_TABS );
		$slots = array();

		if ( in_array( $tab, array_column( $tabs, 'id' ), true ) ) {
			// WordPress itself answers this action for its own `debug` tab; a plugin's tab is not that one.
			/** This action is documented in wp-admin/site-health.php */
			$slots['tab'] = Fragment::capture( fn() => do_action( 'site_health_tab_content', $tab ) );
		}

		return array(
			'slots' => $slots,
			'tabs' => $tabs,
		);
	}


	/**
	 * The classic dashboard widgets other plugins register, each one's content a slot.
	 *
	 * A widget that needs its own script to draw (a chart) arrives without it: what it printed as
	 * markup is what shows.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	private function read_dashboard() {
		global $wp_meta_boxes;

		require_once ABSPATH . 'wp-admin/includes/dashboard.php';

		set_current_screen( 'dashboard' );

		// The dashboard page removes this to keep the native widgets off; here they are what is asked for.
		wp_dashboard_setup();

		$slots = array();
		$tabs = array();

		foreach ( (array) ( $wp_meta_boxes['dashboard'] ?? array() ) as $priorities ) {
			foreach ( (array) $priorities as $boxes ) {
				foreach ( (array) $boxes as $box ) {
					if ( empty( $box['id'] ) || empty( $box['callback'] ) || ! is_callable( $box['callback'] ) || in_array( $box['id'], self::CORE_WIDGETS, true ) ) {
						continue;
					}

					$html = Fragment::capture( fn() => call_user_func( $box['callback'], '', $box ) );

					if ( '' === $html ) {
						continue;
					}

					$slots[ $box['id'] ] = $html;
					$tabs[] = array(
						'id' => (string) $box['id'],
						'label' => trim( wp_strip_all_tags( (string) $box['title'] ) ),
					);
				}
			}
		}

		return array(
			'slots' => $slots,
			// The widgets, in the order they were registered: a name and a title each.
			'tabs' => $tabs,
		);
	}


	/**
	 * The tabs a filter answered that are not the screen's own.
	 *
	 * @since 2.1.0
	 * @param array    $all Tab id → label, as the filter answered.
	 * @param string[] $core Tabs of the native screen.
	 * @return array List of `id`, `label`.
	 */
	private function extra_tabs( array $all, array $core ) {
		$tabs = array();

		foreach ( $all as $id => $label ) {
			$label = trim( wp_strip_all_tags( (string) $label ) );

			if ( '' !== $label && ! in_array( (string) $id, $core, true ) ) {
				$tabs[] = array(
					'id' => sanitize_key( (string) $id ),
					'label' => $label,
				);
			}
		}

		return $tabs;
	}
}
