<?php

namespace MeuMouse\Flexify_Dashboard\Widgets;

defined( 'ABSPATH' ) || exit;

/**
 * Dashboard widgets for the other MeuMouse plugins, described as data over routes they already have.
 *
 * They are the starting value of the `flexify_dashboard/widgets` filter, so each plugin can remove or
 * replace its own widget by id once it ships one itself. Every widget names the plugin it belongs to
 * and the capability its route checks: `Registry` drops the ones whose plugin is inactive or whose
 * capability the user lacks, so a site without these plugins sees none of them.
 *
 * The paths follow each route's answer as it was on 2026-12-02 (Flexify Checkout 6.0, Checkout Pro
 * 6.0, Sellback 1.4, Joinotify 2.8, Bling ERP 1.2, Headpress 1.8, HubGo 3.2, Account Genius 3.0). A
 * path that no longer exists draws a dash instead of breaking the dashboard.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Widgets
 */
class Integrations {

	/**
	 * Every integration widget.
	 *
	 * @since 2.1.0
	 * @return array[]
	 */
	public static function widgets() {
		return array_merge(
			self::flexify_checkout(),
			self::sellback(),
			self::joinotify(),
			self::bling(),
			self::headpress(),
			self::hubgo(),
			self::account_genius()
		);
	}


	/**
	 * Flexify Checkout 6 (logs and the journey funnel) and its Pro add-on (licence, offers).
	 *
	 * @since 2.1.0
	 * @return array[]
	 */
	private static function flexify_checkout() {
		$plugin = 'wc-flexify-checkout/wc-flexify-checkout.php';
		$source = array( 'namespace' => 'flexify-checkout/v1', 'route' => 'admin/logs/stats', 'params' => array( 'range' => '7d' ) );

		return array(
			array(
				'id'         => 'flexify-checkout-health',
				'title'      => __( 'Checkout health', 'flexify-dashboard' ),
				'category'   => 'ecommerce',
				'width'      => 4,
				'plugin'     => $plugin,
				'capability' => 'manage_woocommerce',
				'source'     => $source,
				'renderer'   => 'kpis',
				'fields'     => array(
					'items' => array(
						array( 'label' => __( 'Errors (7 days)', 'flexify-dashboard' ), 'path' => 'stats.totals.errors', 'format' => 'number' ),
						array( 'label' => __( 'Failed payments', 'flexify-dashboard' ), 'path' => 'stats.totals.failed_payments', 'format' => 'number' ),
						array( 'label' => __( 'Refused checkouts', 'flexify-dashboard' ), 'path' => 'stats.totals.refused_checkouts', 'format' => 'number' ),
						array( 'label' => __( 'Open error groups', 'flexify-dashboard' ), 'path' => 'stats.error_groups.open', 'format' => 'number' ),
					),
				),
				'link'       => array( 'label' => __( 'Open Flexify Checkout', 'flexify-dashboard' ), 'url' => admin_url( 'admin.php?page=flexify-checkout-for-woocommerce' ) ),
			),
			array(
				'id'         => 'flexify-checkout-funnel',
				'title'      => __( 'Checkout funnel', 'flexify-dashboard' ),
				'category'   => 'ecommerce',
				'width'      => 4,
				'plugin'     => $plugin,
				'capability' => 'manage_woocommerce',
				'source'     => $source,
				// Only filled when the journey tracking is on; without it the list is empty and says so.
				'renderer'   => 'list',
				'fields'     => array( 'items' => 'stats.journey.funnel', 'title' => 'label', 'value' => 'sessions', 'value_format' => 'number', 'limit' => 8 ),
			),
			array(
				'id'         => 'flexify-checkout-top-errors',
				'title'      => __( 'Checkout errors', 'flexify-dashboard' ),
				'category'   => 'ecommerce',
				'width'      => 4,
				'plugin'     => $plugin,
				'capability' => 'manage_woocommerce',
				'source'     => $source,
				'renderer'   => 'list',
				'fields'     => array( 'items' => 'stats.top_errors', 'title' => 'message', 'meta' => 'channel', 'value' => 'count', 'value_format' => 'number' ),
			),
			array(
				'id'         => 'flexify-checkout-pro-licence',
				'title'      => __( 'Flexify Checkout Pro', 'flexify-dashboard' ),
				'category'   => 'ecommerce',
				'width'      => 4,
				'plugin'     => 'wc-flexify-checkout-pro/wc-flexify-checkout-pro.php',
				'capability' => 'manage_woocommerce',
				'source'     => array( 'namespace' => 'flexify-checkout/v1', 'route' => 'pro/license' ),
				'renderer'   => 'facts',
				'fields'     => array(
					'items' => array(
						array( 'label' => __( 'Licence', 'flexify-dashboard' ), 'path' => 'license.status' ),
						array( 'label' => __( 'Plan', 'flexify-dashboard' ), 'path' => 'license.plan' ),
						array( 'label' => __( 'Expires', 'flexify-dashboard' ), 'path' => 'license.expires_at', 'format' => 'date' ),
						array( 'label' => __( 'Version', 'flexify-dashboard' ), 'path' => 'version' ),
					),
				),
			),
		);
	}


	/**
	 * Sellback: recovered revenue, the trend and the latest abandoned carts. Amounts are in cents.
	 *
	 * @since 2.1.0
	 * @return array[]
	 */
	private static function sellback() {
		$plugin = 'sellback/sellback.php';
		$period = array( 'from' => 'from', 'to' => 'to' );

		return array(
			array(
				'id'         => 'sellback-summary',
				'title'      => __( 'Cart recovery', 'flexify-dashboard' ),
				'category'   => 'ecommerce',
				'width'      => 8,
				'plugin'     => $plugin,
				'capability' => 'manage_sellback',
				'source'     => array( 'namespace' => 'sellback/v1', 'route' => 'admin/analytics/summary', 'period' => $period ),
				'currency'   => '@currency',
				'renderer'   => 'kpis',
				'fields'     => array(
					'items' => array(
						array( 'label' => __( 'Recovered revenue', 'flexify-dashboard' ), 'path' => 'current.recovered_revenue', 'format' => 'money-cents' ),
						array( 'label' => __( 'Recovery rate', 'flexify-dashboard' ), 'path' => 'current.recovery_rate', 'format' => 'ratio' ),
						array( 'label' => __( 'Abandoned value', 'flexify-dashboard' ), 'path' => 'current.abandoned_value', 'format' => 'money-cents' ),
						array( 'label' => __( 'Abandoned carts', 'flexify-dashboard' ), 'path' => 'current.abandoned', 'format' => 'number' ),
					),
				),
				'link'       => array( 'label' => __( 'Open Sellback', 'flexify-dashboard' ), 'url' => admin_url( 'admin.php?page=sellback' ) ),
			),
			array(
				'id'         => 'sellback-trend',
				'title'      => __( 'Abandoned and recovered', 'flexify-dashboard' ),
				'category'   => 'ecommerce',
				'width'      => 8,
				'plugin'     => $plugin,
				'capability' => 'manage_sellback',
				'source'     => array( 'namespace' => 'sellback/v1', 'route' => 'admin/analytics/timeseries', 'period' => $period ),
				'renderer'   => 'series',
				'fields'     => array(
					'labels' => 'days.*.date',
					'chart'  => 'bar',
					'series' => array(
						array( 'name' => __( 'Abandoned', 'flexify-dashboard' ), 'path' => 'days.*.abandoned' ),
						array( 'name' => __( 'Recovered', 'flexify-dashboard' ), 'path' => 'days.*.recovered' ),
					),
				),
			),
			array(
				'id'         => 'sellback-carts',
				'title'      => __( 'Latest abandoned carts', 'flexify-dashboard' ),
				'category'   => 'ecommerce',
				'width'      => 4,
				'plugin'     => $plugin,
				'capability' => 'manage_sellback',
				'source'     => array( 'namespace' => 'sellback/v1', 'route' => 'admin/carts', 'params' => array( 'status' => 'abandoned', 'per_page' => '5' ) ),
				'currency'   => '@0.currency',
				'renderer'   => 'list',
				'fields'     => array( 'items' => '', 'title' => 'contact.name', 'meta' => 'contact.email', 'value' => 'total', 'value_format' => 'money-cents' ),
			),
			array(
				'id'         => 'sellback-channels',
				'title'      => __( 'Recovered by channel', 'flexify-dashboard' ),
				'category'   => 'ecommerce',
				'width'      => 4,
				'plugin'     => $plugin,
				'capability' => 'manage_sellback',
				'source'     => array( 'namespace' => 'sellback/v1', 'route' => 'admin/analytics/breakdown', 'period' => $period ),
				'renderer'   => 'donut',
				'fields'     => array( 'items' => 'channels', 'label' => 'channel', 'value' => 'recovered' ),
			),
		);
	}


	/**
	 * Joinotify: WhatsApp messages by status, the latest failures and the queue.
	 *
	 * @since 2.1.0
	 * @return array[]
	 */
	private static function joinotify() {
		$plugin = 'joinotify/joinotify.php';

		return array(
			array(
				'id'         => 'joinotify-messages',
				'title'      => __( 'WhatsApp messages', 'flexify-dashboard' ),
				'category'   => 'overview',
				'width'      => 8,
				'plugin'     => $plugin,
				'capability' => 'manage_options',
				'source'     => array( 'namespace' => 'joinotify/v1', 'route' => 'admin/history/bootstrap' ),
				'renderer'   => 'kpis',
				'fields'     => array(
					'items' => array(
						array( 'label' => __( 'Sent', 'flexify-dashboard' ), 'path' => 'counts.sent', 'format' => 'number' ),
						array( 'label' => __( 'Delivered', 'flexify-dashboard' ), 'path' => 'counts.delivered', 'format' => 'number' ),
						array( 'label' => __( 'Read', 'flexify-dashboard' ), 'path' => 'counts.read', 'format' => 'number' ),
						array( 'label' => __( 'Failed', 'flexify-dashboard' ), 'path' => 'counts.failed', 'format' => 'number' ),
					),
				),
				'link'       => array( 'label' => __( 'Message history', 'flexify-dashboard' ), 'url' => admin_url( 'admin.php?page=joinotify-history' ) ),
			),
			array(
				'id'         => 'joinotify-failures',
				'title'      => __( 'Failed WhatsApp messages', 'flexify-dashboard' ),
				'category'   => 'overview',
				'width'      => 4,
				'plugin'     => $plugin,
				'capability' => 'manage_options',
				'source'     => array( 'namespace' => 'joinotify/v1', 'route' => 'admin/history', 'params' => array( 'status' => 'failed', 'per_page' => '5' ) ),
				'renderer'   => 'list',
				'fields'     => array( 'items' => 'items', 'title' => 'receiver', 'meta' => 'error_label', 'value' => 'created_at', 'value_format' => 'date' ),
			),
			array(
				'id'         => 'joinotify-queue',
				'title'      => __( 'WhatsApp queue', 'flexify-dashboard' ),
				'category'   => 'overview',
				'width'      => 4,
				'plugin'     => $plugin,
				'capability' => 'manage_options',
				'source'     => array( 'namespace' => 'joinotify/v1', 'route' => 'admin/queue/bootstrap' ),
				'renderer'   => 'facts',
				'fields'     => array(
					'items' => array(
						array( 'label' => __( 'Due now', 'flexify-dashboard' ), 'path' => 'counts.due', 'format' => 'number' ),
						array( 'label' => __( 'Scheduled', 'flexify-dashboard' ), 'path' => 'counts.scheduled', 'format' => 'number' ),
						array( 'label' => __( 'Runs on', 'flexify-dashboard' ), 'path' => 'backend' ),
					),
				),
			),
		);
	}


	/**
	 * Bling ERP: one dashboard answer, read four ways.
	 *
	 * @since 2.1.0
	 * @return array[]
	 */
	private static function bling() {
		$plugin = 'wc-bling-erp/wc-bling-erp.php';
		$source = array( 'namespace' => 'wc-bling-erp/v1', 'route' => 'admin/dashboard/bootstrap' );

		return array(
			array(
				'id'         => 'bling-sync',
				'title'      => __( 'Bling sync', 'flexify-dashboard' ),
				'category'   => 'ecommerce',
				'width'      => 4,
				'plugin'     => $plugin,
				'capability' => 'manage_wc_bling_erp',
				'source'     => $source,
				'renderer'   => 'facts',
				'fields'     => array(
					'items' => array(
						array( 'label' => __( 'Connection', 'flexify-dashboard' ), 'path' => 'connection.status' ),
						array( 'label' => __( 'Products synced', 'flexify-dashboard' ), 'path' => 'linked.products.synced', 'format' => 'number' ),
						array( 'label' => __( 'Products with errors', 'flexify-dashboard' ), 'path' => 'linked.products.error', 'format' => 'number' ),
						array( 'label' => __( 'Orders synced', 'flexify-dashboard' ), 'path' => 'linked.orders.synced', 'format' => 'number' ),
						array( 'label' => __( 'Orders with errors', 'flexify-dashboard' ), 'path' => 'linked.orders.error', 'format' => 'number' ),
					),
				),
				'link'       => array( 'label' => __( 'Open Bling ERP', 'flexify-dashboard' ), 'url' => admin_url( 'admin.php?page=wc-bling-erp' ) ),
			),
			array(
				'id'         => 'bling-queue',
				'title'      => __( 'Bling queue', 'flexify-dashboard' ),
				'category'   => 'ecommerce',
				'width'      => 8,
				'plugin'     => $plugin,
				'capability' => 'manage_wc_bling_erp',
				'source'     => $source,
				'renderer'   => 'kpis',
				'fields'     => array(
					'items' => array(
						array( 'label' => __( 'Pending', 'flexify-dashboard' ), 'path' => 'queue.pending', 'format' => 'number' ),
						array( 'label' => __( 'Running', 'flexify-dashboard' ), 'path' => 'queue.running', 'format' => 'number' ),
						array( 'label' => __( 'Late', 'flexify-dashboard' ), 'path' => 'queue.late', 'format' => 'number' ),
						array( 'label' => __( 'Errors today', 'flexify-dashboard' ), 'path' => 'queue.errors_today', 'format' => 'number' ),
					),
				),
			),
			array(
				'id'         => 'bling-invoices',
				'title'      => __( 'Invoices (NF-e)', 'flexify-dashboard' ),
				'category'   => 'ecommerce',
				'width'      => 4,
				'plugin'     => $plugin,
				'capability' => 'manage_wc_bling_erp',
				'source'     => $source,
				'renderer'   => 'facts',
				'fields'     => array(
					'items' => array(
						array( 'label' => __( 'Authorized (30 days)', 'flexify-dashboard' ), 'path' => 'invoices.authorized_30d', 'format' => 'number' ),
						array( 'label' => __( 'Pending', 'flexify-dashboard' ), 'path' => 'invoices.nfe.pending', 'format' => 'number' ),
						array( 'label' => __( 'Rejected', 'flexify-dashboard' ), 'path' => 'invoices.nfe.rejected', 'format' => 'number' ),
						array( 'label' => __( 'With errors', 'flexify-dashboard' ), 'path' => 'invoices.nfe.error', 'format' => 'number' ),
					),
				),
			),
			array(
				'id'         => 'bling-errors',
				'title'      => __( 'Latest Bling errors', 'flexify-dashboard' ),
				'category'   => 'ecommerce',
				'width'      => 4,
				'plugin'     => $plugin,
				'capability' => 'manage_wc_bling_erp',
				'source'     => $source,
				'renderer'   => 'list',
				'fields'     => array( 'items' => 'recent_errors', 'title' => 'message', 'meta' => 'channel', 'value' => 'created_at', 'value_format' => 'date' ),
			),
		);
	}


	/**
	 * Headpress: revalidation webhooks, the headless health checks and the store search.
	 *
	 * @since 2.1.0
	 * @return array[]
	 */
	private static function headpress() {
		$plugin = 'headpress/headpress.php';

		return array(
			array(
				'id'         => 'headpress-webhooks',
				'title'      => __( 'Storefront revalidation', 'flexify-dashboard' ),
				'category'   => 'overview',
				'width'      => 4,
				'plugin'     => $plugin,
				'capability' => 'manage_headpress',
				'source'     => array( 'namespace' => 'headpress/v1', 'route' => 'admin/webhooks/stats' ),
				'renderer'   => 'facts',
				'fields'     => array(
					'items' => array(
						array( 'label' => __( 'Delivered', 'flexify-dashboard' ), 'path' => 'statuses.delivered', 'format' => 'number' ),
						array( 'label' => __( 'Failed', 'flexify-dashboard' ), 'path' => 'statuses.failed', 'format' => 'number' ),
						array( 'label' => __( 'Retrying', 'flexify-dashboard' ), 'path' => 'statuses.retrying', 'format' => 'number' ),
						array( 'label' => __( 'Last sent', 'flexify-dashboard' ), 'path' => 'last.sent_at', 'format' => 'date' ),
					),
				),
			),
			array(
				'id'         => 'headpress-health',
				'title'      => __( 'Headless health', 'flexify-dashboard' ),
				'category'   => 'overview',
				'width'      => 4,
				'plugin'     => $plugin,
				'capability' => 'manage_headpress',
				'source'     => array( 'namespace' => 'headpress/v1', 'route' => 'admin/health' ),
				'renderer'   => 'checklist',
				'fields'     => array( 'items' => '', 'label' => 'label', 'ok' => 'status', 'hint' => 'message' ),
			),
			array(
				'id'         => 'headpress-search',
				'title'      => __( 'Store search', 'flexify-dashboard' ),
				'category'   => 'ecommerce',
				'width'      => 8,
				'plugin'     => $plugin,
				'capability' => 'manage_headpress',
				// The route exists only while Headpress's search module is on; otherwise the card says so.
				'source'     => array( 'namespace' => 'headpress/v1', 'route' => 'admin/search/overview', 'period' => array( 'from' => 'from', 'to' => 'to' ) ),
				'renderer'   => 'kpis',
				'fields'     => array(
					'items' => array(
						array( 'label' => __( 'Searches', 'flexify-dashboard' ), 'path' => 'totals.searches', 'format' => 'number' ),
						array( 'label' => __( 'Without results', 'flexify-dashboard' ), 'path' => 'totals.zero_rate', 'format' => 'ratio' ),
						array( 'label' => __( 'Click-through', 'flexify-dashboard' ), 'path' => 'totals.ctr', 'format' => 'ratio' ),
						array( 'label' => __( 'Added to cart', 'flexify-dashboard' ), 'path' => 'totals.add_to_cart_rate', 'format' => 'ratio' ),
					),
				),
			),
		);
	}


	/**
	 * HubGo: which shipping integrations are on.
	 *
	 * @since 2.1.0
	 * @return array[]
	 */
	private static function hubgo() {
		return array(
			array(
				'id'         => 'hubgo-integrations',
				'title'      => __( 'Shipping integrations', 'flexify-dashboard' ),
				'category'   => 'ecommerce',
				'width'      => 4,
				'plugin'     => 'hubgo/hubgo.php',
				'capability' => 'manage_woocommerce',
				'source'     => array( 'namespace' => 'hubgo/v1', 'route' => 'integrations' ),
				'renderer'   => 'checklist',
				'fields'     => array( 'items' => 'cards', 'label' => 'title', 'ok' => 'enabled', 'hint' => 'description' ),
			),
		);
	}


	/**
	 * Account Genius: the customer panel's modules and setup.
	 *
	 * @since 2.1.0
	 * @return array[]
	 */
	private static function account_genius() {
		$plugin = 'wc-account-genius/wc-account-genius.php';

		return array(
			array(
				'id'         => 'account-genius-modules',
				'title'      => __( 'Customer panel modules', 'flexify-dashboard' ),
				'category'   => 'ecommerce',
				'width'      => 4,
				'plugin'     => $plugin,
				'capability' => 'manage_account_genius',
				'source'     => array( 'namespace' => 'account-genius/v1', 'route' => 'admin/modules' ),
				'renderer'   => 'checklist',
				'fields'     => array( 'items' => '', 'label' => 'label', 'ok' => 'status', 'hint' => 'unavailable_reason' ),
			),
			array(
				'id'         => 'account-genius-status',
				'title'      => __( 'Customer panel setup', 'flexify-dashboard' ),
				'category'   => 'ecommerce',
				'width'      => 4,
				'plugin'     => $plugin,
				'capability' => 'manage_account_genius',
				'source'     => array( 'namespace' => 'account-genius/v1', 'route' => 'admin/tools/status' ),
				'renderer'   => 'checklist',
				'fields'     => array( 'items' => '', 'label' => 'label', 'ok' => 'status', 'hint' => 'value' ),
			),
		);
	}
}
