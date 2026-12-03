<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\Subscriptions;
use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

defined('ABSPATH') || exit;

/**
 * Class WooCommerceSubscriptionReports
 *
 * The numbers of WooCommerce Subscriptions for the panel's Analytics and dashboard. The plugin has no
 * Analytics integration and no report route: its reports are pages of the legacy WooCommerce
 * reports, whose classes load only there. The period summary and the products report reuse those
 * classes (and their cache); the recurring revenue and the upcoming renewals are read here with one
 * grouped query each, on the orders tables in use (HPOS or posts).
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class WooCommerceSubscriptionReports {

	/**
	 * REST namespace.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const REST_NAMESPACE = 'flexify-dashboard/v1';


	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
	}


	/**
	 * Register REST routes.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_routes() {
		if ( ! Subscriptions::is_active() ) {
			return;
		}

		$day = array(
			'type' => 'string',
			'required' => true,
			'pattern' => '^\d{4}-\d{2}-\d{2}$',
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/woocommerce/subscriptions/reports/summary',
			array(
				'methods' => 'GET',
				'callback' => array( $this, 'get_summary' ),
				'permission_callback' => array( $this, 'can_view' ),
				'args' => array(
					'from' => $day,
					'to' => $day,
				),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/woocommerce/subscriptions/reports/recurring',
			array(
				'methods' => 'GET',
				'callback' => array( $this, 'get_recurring' ),
				'permission_callback' => array( $this, 'can_view' ),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/woocommerce/subscriptions/reports/upcoming',
			array(
				'methods' => 'GET',
				'callback' => array( $this, 'get_upcoming' ),
				'permission_callback' => array( $this, 'can_view' ),
				'args' => array(
					'days' => array(
						'type' => 'integer',
						'default' => 30,
						'minimum' => 1,
						'maximum' => 366,
						'sanitize_callback' => 'absint',
					),
				),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/woocommerce/subscriptions/reports/products',
			array(
				'methods' => 'GET',
				'callback' => array( $this, 'get_products' ),
				'permission_callback' => array( $this, 'can_view' ),
			)
		);
	}


	/**
	 * Reports are for who may see the store's reports.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return bool|WP_Error
	 */
	public function can_view( WP_REST_Request $request ) {
		return RestPermissionChecker::check_permissions( $request, 'view_woocommerce_reports' );
	}


	/**
	 * Sign-ups, renewals and cancellations of a period, as the plugin's dashboard counts them: a
	 * sign-up is a subscription whose parent order was paid in the period, a renewal is a paid renewal
	 * order, a cancellation is a subscription cancelled in it.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_summary( WP_REST_Request $request ) {
		if ( ! class_exists( 'WCS_Report_Dashboard' ) ) {
			return new WP_Error( 'report_unavailable', __( 'WooCommerce Subscriptions reports are not available.', 'flexify-dashboard' ), array( 'status' => 501 ) );
		}

		// The plugin's end date is exclusive: the day after the last one asked for.
		$data = \WCS_Report_Dashboard::get_data(
			array(
				'start_date' => (string) $request->get_param( 'from' ),
				'end_date' => gmdate( 'Y-m-d', strtotime( (string) $request->get_param( 'to' ) . ' +1 day' ) ),
			)
		);

		return new WP_REST_Response(
			array(
				'signup_count' => (int) ( $data->signup_count ?? 0 ),
				'signup_revenue' => (float) ( $data->signup_revenue ?? 0 ),
				'renewal_count' => (int) ( $data->renewal_count ?? 0 ),
				'renewal_revenue' => (float) ( $data->renewal_revenue ?? 0 ),
				'cancel_count' => (int) ( $data->cancel_count ?? 0 ),
				'currency' => get_woocommerce_currency(),
			),
			200
		);
	}


	/**
	 * Active subscriptions grouped by billing period and interval, with their recurring totals: the
	 * panel turns them into monthly recurring revenue (`monthlyRecurring()`), so the normalisation
	 * lives in one tested place.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response
	 */
	public function get_recurring() {
		global $wpdb;

		if ( WooCommerce::is_hpos_enabled() ) {
			$orders = $wpdb->prefix . 'wc_orders';
			$meta = $wpdb->prefix . 'wc_orders_meta';

			// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- table names are ours, no input.
			$rows = $wpdb->get_results(
				"SELECT period.meta_value AS period, interval_meta.meta_value AS billing_interval, o.status AS status, COUNT(*) AS subscriptions, SUM(o.total_amount) AS total
				FROM {$orders} o
				INNER JOIN {$meta} period ON period.order_id = o.id AND period.meta_key = '_billing_period'
				INNER JOIN {$meta} interval_meta ON interval_meta.order_id = o.id AND interval_meta.meta_key = '_billing_interval'
				WHERE o.type = 'shop_subscription' AND o.status IN ('wc-active', 'wc-pending-cancel')
				GROUP BY period.meta_value, interval_meta.meta_value, o.status"
			);
		} else {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- no input.
			$rows = $wpdb->get_results(
				"SELECT period.meta_value AS period, interval_meta.meta_value AS billing_interval, p.post_status AS status, COUNT(*) AS subscriptions, SUM(total.meta_value) AS total
				FROM {$wpdb->posts} p
				INNER JOIN {$wpdb->postmeta} period ON period.post_id = p.ID AND period.meta_key = '_billing_period'
				INNER JOIN {$wpdb->postmeta} interval_meta ON interval_meta.post_id = p.ID AND interval_meta.meta_key = '_billing_interval'
				INNER JOIN {$wpdb->postmeta} total ON total.post_id = p.ID AND total.meta_key = '_order_total'
				WHERE p.post_type = 'shop_subscription' AND p.post_status IN ('wc-active', 'wc-pending-cancel')
				GROUP BY period.meta_value, interval_meta.meta_value, p.post_status"
			);
		}

		$groups = array();

		foreach ( (array) $rows as $row ) {
			$groups[] = array(
				'period' => (string) $row->period,
				'interval' => max( 1, (int) $row->billing_interval ),
				// Pending cancellation still counts as a subscriber, but will not renew.
				'status' => 'wc-pending-cancel' === $row->status ? 'pending-cancel' : 'active',
				'subscriptions' => (int) $row->subscriptions,
				'total' => (float) $row->total,
			);
		}

		return new WP_REST_Response( $groups, 200 );
	}


	/**
	 * Renewals of active subscriptions due in the coming days, by day.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response
	 */
	public function get_upcoming( WP_REST_Request $request ) {
		global $wpdb;

		$days = max( 1, min( 366, (int) $request->get_param( 'days' ) ) );
		$from = gmdate( 'Y-m-d H:i:s' );
		$to = gmdate( 'Y-m-d 23:59:59', strtotime( '+' . $days . ' days' ) );

		if ( WooCommerce::is_hpos_enabled() ) {
			$orders = $wpdb->prefix . 'wc_orders';
			$meta = $wpdb->prefix . 'wc_orders_meta';

			// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- table names are ours.
			$rows = $wpdb->get_results(
				$wpdb->prepare(
					"SELECT DATE(next.meta_value) AS day, COUNT(*) AS renewals, SUM(o.total_amount) AS total
					FROM {$orders} o
					INNER JOIN {$meta} next ON next.order_id = o.id AND next.meta_key = '_schedule_next_payment'
					WHERE o.type = 'shop_subscription' AND o.status = 'wc-active' AND next.meta_value BETWEEN %s AND %s
					GROUP BY DATE(next.meta_value) ORDER BY day",
					$from,
					$to
				)
			);
		} else {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery
			$rows = $wpdb->get_results(
				$wpdb->prepare(
					"SELECT DATE(next.meta_value) AS day, COUNT(*) AS renewals, SUM(total.meta_value) AS total
					FROM {$wpdb->posts} p
					INNER JOIN {$wpdb->postmeta} next ON next.post_id = p.ID AND next.meta_key = '_schedule_next_payment'
					INNER JOIN {$wpdb->postmeta} total ON total.post_id = p.ID AND total.meta_key = '_order_total'
					WHERE p.post_type = 'shop_subscription' AND p.post_status = 'wc-active' AND next.meta_value BETWEEN %s AND %s
					GROUP BY DATE(next.meta_value) ORDER BY day",
					$from,
					$to
				)
			);
		}

		$list = array();

		foreach ( (array) $rows as $row ) {
			$list[] = array(
				'day' => (string) $row->day,
				'renewals' => (int) $row->renewals,
				'total' => (float) $row->total,
			);
		}

		return new WP_REST_Response( $list, 200 );
	}


	/**
	 * Subscriptions by product, as the plugin's "by product" report computes them.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_products() {
		// The report is a list table: its parent loads only on admin screens.
		if ( ! class_exists( 'WP_List_Table' ) ) {
			require_once ABSPATH . 'wp-admin/includes/class-wp-list-table.php';
		}

		if ( ! class_exists( 'WCS_Report_Subscription_By_Product' ) ) {
			return new WP_Error( 'report_unavailable', __( 'WooCommerce Subscriptions reports are not available.', 'flexify-dashboard' ), array( 'status' => 501 ) );
		}

		$list = array();

		foreach ( (array) \WCS_Report_Subscription_By_Product::get_data() as $row ) {
			$list[] = array(
				'product_id' => (int) $row->product_id,
				'parent_id' => (int) $row->parent_product_id,
				'name' => wp_strip_all_tags( (string) $row->product_name ),
				'subscriptions' => (int) $row->subscription_count,
				'recurring_total' => (float) $row->recurring_total,
				'product_total' => (float) ( $row->product_total ?? 0 ),
			);
		}

		return new WP_REST_Response( $list, 200 );
	}
}
