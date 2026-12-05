<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\PixelYourSite;

use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;
use MeuMouse\Flexify_Dashboard\Rest\PixelYourSite as Routes;

defined('ABSPATH') || exit;

/**
 * Class PixelYourSite
 *
 * Brings PixelYourSite's purchase report into the panel: the dashboard widgets
 * (`Widgets\Integrations`), and the routes they read.
 *
 * The plugin is optional. Every hook here asks `Adapter` first, so a site without PixelYourSite,
 * or with an edition the adapter does not read, gets nothing registered and nothing drawn.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\PixelYourSite
 * @author MeuMouse.com
 */
class PixelYourSite {

	/**
	 * Id of the verdict filter of the orders list.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const ORDER_FILTER = 'pys_purchase';

	/**
	 * Query parameter of `wc/v3/orders` that takes the verdict. Prefixed like the panel's own, so
	 * it never collides with a WooCommerce argument.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const ORDER_PARAM = 'fd_pys_purchase';


	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		new Routes();

		add_filter( 'flexify_dashboard/widgets', array( $this, 'add_widgets' ) );
		add_filter( 'flexify-dashboard/woocommerce/js-data', array( $this, 'add_order_filter' ) );
		// After the panel's own order filters, so the verdict narrows what they left.
		add_filter( 'woocommerce_rest_orders_prepare_object_query', array( $this, 'filter_orders_query' ), 30, 2 );
		add_filter( 'flexify-dashboard/woocommerce/order-panels', array( $this, 'add_order_panel' ), 10, 2 );
	}


	/**
	 * Add the plugin's box of the order screen as a panel of the order details.
	 *
	 * Follows the box's own switch ("Order page" in the plugin's WooCommerce settings). Orders
	 * only: the plugin's report is about purchases, not about subscriptions or refunds.
	 *
	 * @since 2.1.0
	 * @param array     $panels Panels described so far.
	 * @param \WC_Order $order Order.
	 * @return array
	 */
	public function add_order_panel( $panels, $order ) {
		$panels = is_array( $panels ) ? $panels : array();

		if ( ! $order instanceof \WC_Order || 'shop_order' !== $order->get_type() || ! Adapter::is_surface_on( 'order' ) ) {
			return $panels;
		}

		$panel = OrderPanel::describe( $order->get_id() );

		if ( $panel ) {
			$panels[] = $panel;
		}

		return $panels;
	}


	/**
	 * Address of the orders list narrowed to one verdict.
	 *
	 * @since 2.1.0
	 * @param string $verdict One of `Adapter::VERDICT_FILTERS`.
	 * @return string
	 */
	public static function orders_url( $verdict ) {
		$list = WooCommerce::is_hpos_enabled() ? admin_url( 'admin.php?page=wc-orders' ) : admin_url( 'edit.php?post_type=shop_order' );

		// The list keeps its filters in the hash; an extension's filter is prefixed with `x_`.
		return $list . '#/?x_' . self::ORDER_FILTER . '=' . rawurlencode( $verdict );
	}


	/**
	 * Describe the verdict filter to the orders list.
	 *
	 * It stands in for the summary box and the links the plugin prints above the native list, and
	 * follows the same switch ("Orders list" in the plugin's WooCommerce settings).
	 *
	 * @since 2.1.0
	 * @param array $data Store data printed for the WooCommerce screens.
	 * @return array
	 */
	public function add_order_filter( $data ) {
		if ( ! is_array( $data ) || ! Adapter::is_surface_on( 'list' ) ) {
			return $data;
		}

		// No counts beside the labels: the plugin keeps its summary for an hour and counts trashed
		// orders, so a number here would disagree with the list it filters.
		$options = array(
			array( 'value' => 'attention', 'label' => __( 'Needs attention', 'flexify-dashboard' ) ),
			array( 'value' => 'tracked', 'label' => __( 'Tracked', 'flexify-dashboard' ) ),
			array( 'value' => 'not_tracked', 'label' => __( 'Not tracked', 'flexify-dashboard' ) ),
			array( 'value' => 'skipped', 'label' => __( 'Blocked', 'flexify-dashboard' ) ),
		);

		$filters = isset( $data['order_filters'] ) && is_array( $data['order_filters'] ) ? $data['order_filters'] : array();
		$filters[] = array(
			'id' => self::ORDER_FILTER,
			'param' => self::ORDER_PARAM,
			/* translators: %d: number of days */
			'label' => sprintf( __( 'Purchase tracking (%d days)', 'flexify-dashboard' ), Adapter::window_days() ),
			'placeholder' => __( 'Any tracking', 'flexify-dashboard' ),
			'options' => $options,
		);
		$data['order_filters'] = $filters;

		return $data;
	}


	/**
	 * Narrow `wc/v3/orders` to the orders of one verdict.
	 *
	 * The plugin keeps the verdicts in a table of its own, so the filter is a list of ids: the
	 * same list its filter gives the native table.
	 *
	 * @since 2.1.0
	 * @param array            $args Query arguments.
	 * @param \WP_REST_Request $request Request.
	 * @return array
	 */
	public function filter_orders_query( $args, $request ) {
		$verdict = sanitize_key( (string) $request->get_param( self::ORDER_PARAM ) );

		if ( '' === $verdict || ! Adapter::is_surface_on( 'list' ) ) {
			return $args;
		}

		$ids = Adapter::order_ids( $verdict );

		if ( null === $ids ) {
			return $args;
		}

		$included = isset( $args['post__in'] ) && is_array( $args['post__in'] ) && $args['post__in'] ? array_intersect( $args['post__in'], $ids ) : $ids;
		$args['post__in'] = $included ? array_values( $included ) : array( 0 );

		return $args;
	}


	/**
	 * Add the dashboard widgets: the purchases of the report's window, where they were sent, and
	 * how the tracking is set up.
	 *
	 * The first two stand in for the widget the plugin adds to the WordPress dashboard, so they
	 * follow its switch ("Dashboard widget" in the plugin's WooCommerce settings). The report keeps
	 * a fixed window, which is why none of them takes the dashboard period.
	 *
	 * @since 2.1.0
	 * @param array $widgets Widget definitions.
	 * @return array
	 */
	public function add_widgets( $widgets ) {
		$widgets = is_array( $widgets ) ? $widgets : array();

		if ( ! Adapter::is_available() ) {
			return $widgets;
		}

		$days = Adapter::window_days();
		$source = fn( $route ) => array( 'namespace' => Routes::NAMESPACE, 'route' => 'pixelyoursite/' . $route );

		if ( Adapter::is_surface_on( 'widget' ) ) {
			$widgets[] = array(
				'id' => 'pixelyoursite-purchases',
				/* translators: %d: number of days */
				'title' => sprintf( __( 'Purchase tracking (%d days)', 'flexify-dashboard' ), $days ),
				'category' => 'ecommerce',
				'width' => 8,
				'plugin' => Adapter::PLUGIN,
				'capability' => Adapter::REPORTS_CAPABILITY,
				'source' => $source( 'summary' ),
				'currency' => '@currency',
				'renderer' => 'kpis',
				'fields' => array(
					'items' => array(
						array( 'label' => __( 'Purchases tracked', 'flexify-dashboard' ), 'path' => 'tracked_percent', 'format' => 'percent' ),
						array( 'label' => __( 'Tracked value', 'flexify-dashboard' ), 'path' => 'value_tracked', 'format' => 'money' ),
						array( 'label' => __( 'Not tracked', 'flexify-dashboard' ), 'path' => 'not_tracked', 'format' => 'number' ),
						array( 'label' => __( 'Need attention', 'flexify-dashboard' ), 'path' => 'attention', 'format' => 'number' ),
					),
				),
				// The orders behind "Need attention", when the plugin lets the list be narrowed to them.
				'link' => Adapter::is_surface_on( 'list' )
					? array( 'label' => __( 'Orders that need attention', 'flexify-dashboard' ), 'url' => self::orders_url( 'attention' ) )
					: array( 'label' => __( 'Purchase report settings', 'flexify-dashboard' ), 'url' => Adapter::url( 'woo' ) ),
			);

			$widgets[] = array(
				'id' => 'pixelyoursite-platforms',
				/* translators: %d: number of days */
				'title' => sprintf( __( 'Purchases sent by tag (%d days)', 'flexify-dashboard' ), $days ),
				'category' => 'ecommerce',
				'width' => 4,
				'plugin' => Adapter::PLUGIN,
				'capability' => Adapter::REPORTS_CAPABILITY,
				'source' => $source( 'summary' ),
				'renderer' => 'list',
				'fields' => array( 'items' => 'platforms', 'title' => 'label', 'meta' => 'detail', 'value' => 'sent', 'value_format' => 'number', 'limit' => 8 ),
			);
		}

		// Revenue by where the buyer came from: the visit the plugin stores with each order.
		$origins = array(
			/* translators: %d: number of days */
			'sources' => __( 'Sales by traffic source (%d days)', 'flexify-dashboard' ),
			/* translators: %d: number of days */
			'campaigns' => __( 'Sales by campaign (%d days)', 'flexify-dashboard' ),
			/* translators: %d: number of days */
			'landings' => __( 'Sales by landing page (%d days)', 'flexify-dashboard' ),
		);

		foreach ( $origins as $list => $title ) {
			$widgets[] = array(
				'id' => 'pixelyoursite-' . $list,
				'title' => sprintf( $title, $days ),
				'category' => 'ecommerce',
				'width' => 4,
				'plugin' => Adapter::PLUGIN,
				'capability' => Adapter::REPORTS_CAPABILITY,
				'source' => $source( 'sources' ),
				'currency' => '@currency',
				'renderer' => 'list',
				'fields' => array( 'items' => $list, 'title' => 'label', 'meta' => 'detail', 'value' => 'revenue', 'value_format' => 'money', 'limit' => 6 ),
			);
		}

		$widgets[] = array(
			'id' => 'pixelyoursite-audit',
			'title' => __( 'Tracking setup', 'flexify-dashboard' ),
			'category' => 'ecommerce',
			'width' => 4,
			'plugin' => Adapter::PLUGIN,
			'capability' => Adapter::SETTINGS_CAPABILITY,
			'source' => $source( 'audit' ),
			'renderer' => 'checklist',
			'fields' => array( 'items' => 'checks', 'label' => 'label', 'ok' => 'ok', 'hint' => 'hint' ),
			'link' => array( 'label' => __( 'Open PixelYourSite', 'flexify-dashboard' ), 'url' => Adapter::url( 'settings' ) ),
			'actions' => array_merge(
				array(
					array( 'id' => 'utm', 'label' => __( 'UTM builder', 'flexify-dashboard' ), 'url' => Adapter::url( 'utm' ) ),
					array( 'id' => 'system', 'label' => __( 'System report', 'flexify-dashboard' ), 'url' => Adapter::url( 'system' ) ),
				),
				Adapter::can_send_summary() ? array(
					array(
						'id' => 'summary-email',
						'label' => __( 'Send me the summary e-mail', 'flexify-dashboard' ),
						'request' => array( 'namespace' => Routes::NAMESPACE, 'route' => 'pixelyoursite/summary-email' ),
					),
				) : array()
			),
		);

		return $widgets;
	}
}
