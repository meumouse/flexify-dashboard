<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\WooCommerce;

use WC_Order;
use WP_REST_Request;

defined('ABSPATH') || exit;

/**
 * Class SubscriptionOrders
 *
 * What an order is to WooCommerce Subscriptions, in the orders of the panel: the order that started a
 * subscription, a renewal, a switch or a resubscription. The plugin's orders list shows it in a column
 * and filters by it; the panel's list reads orders from `wc/v3`, so the relation travels as a field of
 * the order (`flexify_subscription_relation`) and the filter as a parameter of the list query
 * (`fd_subscription_relation`).
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\WooCommerce
 * @author MeuMouse.com
 */
class SubscriptionOrders {

	/**
	 * Name of the field added to the order response.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const REST_FIELD = 'flexify_subscription_relation';

	/**
	 * Order meta of each relation the plugin stores on the order.
	 *
	 * @since 2.1.0
	 * @var array
	 */
	const RELATION_META = array(
		'renewal' => '_subscription_renewal',
		'switch' => '_subscription_switch',
		'resubscribe' => '_subscription_resubscribe',
	);


	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'rest_api_init', array( $this, 'register_rest_field' ) );
		// After the panel's own order filters, so the relation narrows what they left.
		add_filter( 'woocommerce_rest_orders_prepare_object_query', array( $this, 'filter_orders_query' ), 20, 2 );
	}


	/**
	 * Register the relation field on orders.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_rest_field() {
		if ( ! Subscriptions::is_active() ) {
			return;
		}

		register_rest_field(
			'shop_order',
			self::REST_FIELD,
			array(
				'get_callback' => array( __CLASS__, 'rest_get' ),
				'schema' => array(
					'description' => __( 'What the order is to WooCommerce Subscriptions: parent, renewal, switch, resubscribe, or empty.', 'flexify-dashboard' ),
					'type' => 'string',
					'context' => array( 'view', 'edit' ),
					'readonly' => true,
				),
			)
		);
	}


	/**
	 * The relation of an order in the response.
	 *
	 * @since 2.1.0
	 * @param array $data Response data.
	 * @return string
	 */
	public static function rest_get( $data ) {
		$order = wc_get_order( absint( $data['id'] ?? 0 ) );

		return $order instanceof WC_Order ? self::get_relation( $order ) : '';
	}


	/**
	 * What an order is to the plugin, the way its orders list tells it.
	 *
	 * @since 2.1.0
	 * @param WC_Order $order Order.
	 * @return string `parent`, `renewal`, `switch`, `resubscribe` or ''.
	 */
	public static function get_relation( WC_Order $order ) {
		if ( function_exists( 'wcs_order_contains_renewal' ) && wcs_order_contains_renewal( $order ) ) {
			return 'renewal';
		}

		if ( function_exists( 'wcs_order_contains_switch' ) && wcs_order_contains_switch( $order ) ) {
			return 'switch';
		}

		if ( function_exists( 'wcs_order_contains_resubscribe' ) && wcs_order_contains_resubscribe( $order ) ) {
			return 'resubscribe';
		}

		if ( function_exists( 'wcs_order_contains_subscription' ) && wcs_order_contains_subscription( $order, 'parent' ) ) {
			return 'parent';
		}

		return '';
	}


	/**
	 * Narrow the orders list to one relation.
	 *
	 * @since 2.1.0
	 * @param array $args Query arguments.
	 * @param WP_REST_Request $request Request.
	 * @return array
	 */
	public function filter_orders_query( $args, $request ) {
		$relation = sanitize_key( (string) $request->get_param( 'fd_subscription_relation' ) );

		if ( '' === $relation || ! Subscriptions::is_active() ) {
			return $args;
		}

		if ( isset( self::RELATION_META[ $relation ] ) ) {
			$meta_query = isset( $args['meta_query'] ) && is_array( $args['meta_query'] ) ? $args['meta_query'] : array(); // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query
			$meta_query[] = array(
				'key' => self::RELATION_META[ $relation ],
				'compare' => 'EXISTS',
			);
			$args['meta_query'] = $meta_query; // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query

			return $args;
		}

		if ( 'parent' === $relation ) {
			// A parent order carries no mark of its own: it is the parent of a subscription.
			$parents = self::get_parent_order_ids();
			$included = isset( $args['post__in'] ) && is_array( $args['post__in'] ) && $args['post__in'] ? array_intersect( $args['post__in'], $parents ) : $parents;
			$args['post__in'] = $included ? array_values( $included ) : array( 0 );
		}

		return $args;
	}


	/**
	 * Ids of the orders that started a subscription.
	 *
	 * @since 2.1.0
	 * @return int[]
	 */
	private static function get_parent_order_ids() {
		global $wpdb;

		if ( WooCommerce::is_hpos_enabled() ) {
			$table = $wpdb->prefix . 'wc_orders';

			// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- the table name is ours, no input.
			return array_map( 'intval', (array) $wpdb->get_col( "SELECT DISTINCT parent_order_id FROM {$table} WHERE type = 'shop_subscription' AND parent_order_id > 0" ) );
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- no input.
		return array_map( 'intval', (array) $wpdb->get_col( "SELECT DISTINCT post_parent FROM {$wpdb->posts} WHERE post_type = 'shop_subscription' AND post_parent > 0" ) );
	}
}
