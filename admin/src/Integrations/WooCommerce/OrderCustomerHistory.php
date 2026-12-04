<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\WooCommerce;

use Automattic\WooCommerce\Internal\Admin\Orders\MetaBoxes\CustomerHistory;
use ReflectionMethod;
use Throwable;
use WC_Order;

defined('ABSPATH') || exit;

/**
 * Class OrderCustomerHistory
 *
 * The numbers of WooCommerce's "Customer history" box on the order screen: orders, revenue and
 * average order value of the order's customer (a registered account, or a guest by billing email).
 *
 * The box only prints a template, and the method that builds its numbers is private. It is called
 * by reflection on purpose: the query leaves out the statuses the Analytics settings exclude and
 * subtracts refunds, with one SQL for HPOS and the Analytics report for posts storage. A copy of
 * it here would drift from the box the merchant sees in the classic editor.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\WooCommerce
 * @author MeuMouse.com
 */
class OrderCustomerHistory {

	/**
	 * Get the customer history of an order, as the native box shows it.
	 *
	 * Null where WooCommerce shows no box: Analytics off (the box is only added with it on), a
	 * draft being created, or a WooCommerce version without the box.
	 *
	 * @since 2.1.0
	 * @param WC_Order $order Order.
	 * @return array{orders_count: int, total_spend: float, avg_order_value: float, description: string}|null
	 */
	public static function get( WC_Order $order ) {
		if ( 'yes' !== get_option( 'woocommerce_analytics_enabled' ) || 'auto-draft' === $order->get_status() ) {
			return null;
		}

		if ( ! class_exists( CustomerHistory::class ) || ! method_exists( CustomerHistory::class, 'get_customer_history' ) ) {
			return null;
		}

		try {
			$method = new ReflectionMethod( CustomerHistory::class, 'get_customer_history' );
			$method->setAccessible( true );
			$history = (array) $method->invoke( wc_get_container()->get( CustomerHistory::class ), $order );
		} catch ( Throwable $error ) {
			return null;
		}

		return array(
			'orders_count' => (int) ( $history['orders_count'] ?? 0 ),
			'total_spend' => (float) ( $history['total_spend'] ?? 0 ),
			'avg_order_value' => (float) ( $history['avg_order_value'] ?? 0 ),
			'description' => (string) ( $history['tooltip'] ?? '' ),
		);
	}
}
