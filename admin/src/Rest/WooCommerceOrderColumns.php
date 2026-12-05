<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;

use WC_Order;

defined('ABSPATH') || exit;

/**
 * Class WooCommerceOrderColumns
 *
 * The columns other plugins add to WooCommerce's orders list (an ERP's sync state, a tracking
 * code), for the orders the plugin's own list has on screen.
 *
 * This is not a REST route, and cannot be one, for the reason `PostsTables` gives: extensions
 * register `manage_woocommerce_page_wc-orders_columns` and its `_custom_column` action from classes
 * they only load behind `is_admin()`, which is false while REST answers. A route would return no
 * columns at all and say nothing about it. So this is an admin page that answers JSON and nothing
 * else: `admin.php?page=flexify-dashboard-order-columns&ids=1,2,3&_wpnonce=<wp_rest nonce>`.
 *
 * It answers `columns` (`key`, `label`, in the order the extensions placed them, without the ones
 * WooCommerce itself draws) and `cells` (order id → column key → HTML). The HTML is what the
 * extension echoed, cut down to inline formatting, links and images.
 *
 * An extension needs nothing new to show up here: the hooks are the ones of WooCommerce's list, for
 * HPOS (`manage_woocommerce_page_wc-orders_columns`, `woocommerce_shop_order_list_table_columns`,
 * `manage_woocommerce_page_wc-orders_custom_column`, `woocommerce_shop_order_list_table_custom_column`)
 * and for the posts storage (`manage_edit-shop_order_columns`, `manage_shop_order_posts_custom_column`).
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class WooCommerceOrderColumns {

	/**
	 * Hidden page slug.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const PAGE_SLUG = 'flexify-dashboard-order-columns';

	/**
	 * Most orders answered at once: the largest page the list offers.
	 *
	 * @since 2.1.0
	 * @var int
	 */
	const LIMIT = 100;

	/**
	 * Columns of WooCommerce's own list. The plugin's list draws these itself, from the REST API.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const CORE_COLUMNS = array( 'cb', 'order_number', 'order_date', 'order_status', 'billing_address', 'shipping_address', 'order_total', 'wc_actions' );

	/**
	 * Extension columns the plugin's list already draws from its own data: what an order is to a
	 * subscription is a badge under the order number (`SubscriptionOrders`).
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const DRAWN_COLUMNS = array( 'subscription_relationship' );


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
		if ( ! WooCommerce::is_active() ) {
			return;
		}

		$hook = add_submenu_page( '', 'Order columns', 'Order columns', 'edit_shop_orders', self::PAGE_SLUG, '__return_null' );

		// `load-{$hook}` fires before admin-header.php prints anything: answering there sends JSON alone.
		if ( $hook ) {
			add_action( "load-{$hook}", array( $this, 'send' ) );
		}
	}


	/**
	 * Answer with the columns and the cells of the requested orders.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function send() {
		$nonce = isset( $_GET['_wpnonce'] ) ? sanitize_text_field( wp_unslash( $_GET['_wpnonce'] ) ) : '';

		if ( ! wp_verify_nonce( $nonce, 'wp_rest' ) ) {
			wp_send_json_error( null, 403 );
		}

		$ids = array_slice( wp_parse_id_list( isset( $_GET['ids'] ) ? sanitize_text_field( wp_unslash( $_GET['ids'] ) ) : '' ), 0, self::LIMIT );
		$hpos = WooCommerce::is_hpos_enabled();

		// Whatever a callback prints outside a cell would arrive glued to the front of the JSON.
		ob_start();

		// Extensions that look at the screen before adding or drawing a column expect the orders list.
		set_current_screen( $hpos ? 'woocommerce_page_wc-orders' : 'edit-shop_order' );

		$columns = $this->get_columns( $hpos );
		$cells = array();

		foreach ( $ids as $id ) {
			$order = wc_get_order( $id );

			if ( ! $order instanceof WC_Order || ! current_user_can( 'edit_shop_order', $id ) ) {
				continue;
			}

			foreach ( $columns as $column ) {
				$cells[ $id ][ $column['key'] ] = $this->render_cell( $column['key'], $order, $hpos );
			}
		}

		ob_end_clean();

		wp_send_json(
			array(
				'columns' => $columns,
				// An object even when empty: an empty PHP array would be a JSON list.
				'cells' => (object) $cells,
			)
		);
	}


	/**
	 * The columns extensions added to the orders list.
	 *
	 * @since 2.1.0
	 * @param bool $hpos Whether orders live in their own tables.
	 * @return array List of `key`, `label`.
	 */
	private function get_columns( $hpos ) {
		// Extensions place their column next to one of WooCommerce's, so the filters start from those.
		$core = array_fill_keys( self::CORE_COLUMNS, '' );

		if ( $hpos ) {
			/** This filter is documented in woocommerce/src/Internal/Admin/Orders/ListTable.php */
			$all = apply_filters( 'woocommerce_shop_order_list_table_columns', $core );

			/** This filter is documented in wp-admin/includes/class-wp-screen.php */
			$all = apply_filters( 'manage_woocommerce_page_wc-orders_columns', $all );
		} else {
			/** This filter is documented in wp-admin/includes/class-wp-screen.php */
			$all = apply_filters( 'manage_edit-shop_order_columns', $core );
		}

		$columns = array();

		foreach ( array_diff_key( (array) $all, $core, array_flip( self::DRAWN_COLUMNS ) ) as $key => $label ) {
			$label = trim( wp_strip_all_tags( (string) $label ) );

			$columns[] = array(
				'key' => (string) $key,
				// A header that is only an icon has no text to show.
				'label' => '' === $label ? (string) $key : $label,
			);
		}

		return $columns;
	}


	/**
	 * What the extensions print in a column for an order.
	 *
	 * @since 2.1.0
	 * @param string   $key Column key.
	 * @param WC_Order $order Order.
	 * @param bool     $hpos Whether orders live in their own tables.
	 * @return string
	 */
	private function render_cell( $key, WC_Order $order, $hpos ) {
		ob_start();

		if ( $hpos ) {
			/** This action is documented in woocommerce/src/Internal/Admin/Orders/ListTable.php */
			do_action( 'woocommerce_shop_order_list_table_custom_column', $key, $order );

			/** This action is documented in woocommerce/src/Internal/Admin/Orders/ListTable.php */
			do_action( 'manage_woocommerce_page_wc-orders_custom_column', $key, $order );
		} else {
			global $post, $the_order;

			// Callbacks of the posts list read the row from these, as inside WordPress's loop.
			$post = get_post( $order->get_id() ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
			$the_order = $order; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited

			/** This action is documented in wp-admin/includes/class-wp-posts-list-table.php */
			do_action( 'manage_shop_order_posts_custom_column', $key, $order->get_id() );
		}

		// wp_kses drops a tag and keeps what was between its ends: the code of a script, the label of
		// a button nothing on this screen would answer.
		$html = preg_replace( '#<(script|style|button|select|textarea)\b[^>]*>.*?</\1>#is', '', (string) ob_get_clean() );

		return trim( wp_kses( (string) $html, self::allowed_html() ) );
	}


	/**
	 * What a cell may hold: inline formatting, links and images. Controls and scripts are dropped,
	 * since the script that would wire them is not on the screen.
	 *
	 * `style` stays (filtered by `safecss_filter_attr`): extensions draw their badges with it.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	private static function allowed_html() {
		$common = array(
			'class' => true,
			'style' => true,
			'title' => true,
			'aria-label' => true,
			'aria-hidden' => true,
		);

		$allowed = array_fill_keys( array( 'span', 'div', 'p', 'br', 'strong', 'b', 'em', 'i', 'small', 'mark', 'code', 'abbr', 'ul', 'ol', 'li' ), $common );

		$allowed['a'] = $common + array(
			'href' => true,
			'target' => true,
			'rel' => true,
		);
		$allowed['time'] = $common + array( 'datetime' => true );
		$allowed['img'] = $common + array(
			'src' => true,
			'alt' => true,
			'width' => true,
			'height' => true,
		);

		return $allowed;
	}
}
