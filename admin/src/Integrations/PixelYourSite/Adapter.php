<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\PixelYourSite;

defined('ABSPATH') || exit;

/**
 * Class Adapter
 *
 * The only place that calls into PixelYourSite.
 *
 * The plugin has no REST route to read its purchase report from, and the classes that hold it are
 * its own business, free to change in any release. So every call here first checks that the class
 * and the method are still there, runs inside a `try`, and answers `null` when something moved:
 * the widget, the filter or the panel that asked then shows nothing, and the rest of the panel
 * never learns the shape of the other plugin's arrays.
 *
 * Only the free edition is read. PixelYourSite Pro keeps another shape in the same table and the
 * same transient, so with it active the integration stands down.
 *
 * Written against PixelYourSite 11.4 (the "Native Data Tracking and Reporting" classes).
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\PixelYourSite
 * @author MeuMouse.com
 */
class Adapter {

	/**
	 * Plugin file, as WordPress names an active plugin.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const PLUGIN = 'pixelyoursite/facebook-pixel-master.php';

	/**
	 * Capability of the purchase report, granted by the roles chosen in the plugin's settings.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const REPORTS_CAPABILITY = 'manage_pys_reports';

	/**
	 * Capability of the plugin's own settings.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const SETTINGS_CAPABILITY = 'manage_pys';

	/**
	 * Days the plugin's report table keeps. Read from the plugin when it says so.
	 *
	 * @since 2.1.0
	 * @var int
	 */
	const WINDOW_DAYS = 30;

	/**
	 * The plugin's switches for each place its report shows, without the store prefix.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const SURFACES = array(
		'widget' => 'purchase_dashboard_widget',
		'list' => 'enabled_show_tracking_type',
		'order' => 'enabled_display_data_to_orders',
	);

	/**
	 * Verdicts the orders list can be narrowed to, as the plugin names them.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const VERDICT_FILTERS = array( 'attention', 'tracked', 'not_tracked', 'skipped' );

	/**
	 * The plugin's classes this adapter reads.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const REPORT = '\PixelYourSite\PurchaseReport';
	const REPORT_ADMIN = '\PixelYourSite\PurchaseReportAdmin';
	const REPORT_SUMMARY = '\PixelYourSite\PurchaseReportSummary';
	const REPORT_CACHE = '\PixelYourSite\PurchaseReportCache';
	const REPORT_ORDER_DATA = '\PixelYourSite\PurchaseReportOrderData';
	const AUDIT = '\PixelYourSite\MCP\Abilities\GetTrackingAuditAbility';
	const REPORT_EMAIL = '\PixelYourSite\PurchaseReportEmail';


	/**
	 * Is the free edition running with its purchase report, on a store?
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	public static function is_available() {
		if ( ! function_exists( '\PixelYourSite\PYS' ) || ! class_exists( 'WooCommerce' ) ) {
			return false;
		}

		if ( function_exists( 'isPysProActive' ) && isPysProActive() ) {
			return false;
		}

		return self::has( self::REPORT_ADMIN, 'isSurfaceOn' ) && self::has( self::REPORT_ADMIN, 'widgetSummary' );
	}


	/**
	 * May the current user read the purchase report?
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	public static function can_view_reports() {
		return self::is_available() && current_user_can( self::REPORTS_CAPABILITY );
	}


	/**
	 * May the current user read how the tracking is set up?
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	public static function can_view_settings() {
		return self::is_available() && current_user_can( self::SETTINGS_CAPABILITY );
	}


	/**
	 * Is one of the report's places switched on in the plugin, for this user?
	 *
	 * The plugin's own check: its switch, its capability and WooCommerce.
	 *
	 * @since 2.1.0
	 * @param string $surface `widget`, `list` or `order`.
	 * @return bool
	 */
	public static function is_surface_on( $surface ) {
		if ( ! isset( self::SURFACES[ $surface ] ) || ! self::is_available() ) {
			return false;
		}

		return (bool) self::call( self::REPORT_ADMIN, 'isSurfaceOn', array( self::SURFACES[ $surface ], 'woo' ) );
	}


	/**
	 * Address of one of the plugin's own screens.
	 *
	 * @since 2.1.0
	 * @param string $screen `settings`, `woo`, `utm` or `system`.
	 * @return string
	 */
	public static function url( $screen = 'settings' ) {
		$pages = array(
			'settings' => 'admin.php?page=pixelyoursite',
			'woo' => 'admin.php?page=pixelyoursite&tab=woo',
			'utm' => 'admin.php?page=pixelyoursite_utm',
			'system' => 'admin.php?page=pixelyoursite_report',
		);

		return admin_url( $pages[ $screen ] ?? $pages['settings'] );
	}


	/**
	 * The purchases of the report's window: how many were tracked, their value and where they went.
	 *
	 * Amounts are null when the orders mix currencies, as the plugin leaves them out too.
	 *
	 * @since 2.1.0
	 * @return array{days: int, filling: bool, total: int, tracked: int, not_tracked: int, blocked: int, attention: int, tracked_percent: int, currency: string, value_total: float|null, value_tracked: float|null, value_not_tracked: float|null, platforms: array<int, array{id: string, label: string, sent: int, api: int, detail: string}>, ad_click_orders: int, ad_clicks: array<int, array{label: string, orders: int}>}|null
	 */
	public static function summary() {
		$summary = self::is_available() ? self::call( self::REPORT_ADMIN, 'widgetSummary', array( 'woo' ) ) : null;

		if ( ! is_array( $summary ) || ! isset( $summary['total'], $summary['tracked'] ) ) {
			return null;
		}

		$total = (int) $summary['total'];
		$tracked = (int) $summary['tracked'];
		$verdicts = is_array( $summary['by_verdict'] ?? null ) ? $summary['by_verdict'] : array();
		$platforms = array();

		foreach ( (array) ( $summary['platforms'] ?? array() ) as $id => $counts ) {
			$sent = (int) ( $counts['sent'] ?? 0 );
			$api = (int) ( $counts['api'] ?? 0 );

			$platforms[] = array(
				'id' => (string) $id,
				'label' => (string) ( $counts['label'] ?? $id ),
				'sent' => $sent,
				'api' => $api,
				'detail' => $api > 0
					/* translators: %d: number of purchases */
					? sprintf( _n( '%d purchase also sent by the API', '%d purchases also sent by the API', $api, 'flexify-dashboard' ), $api )
					: __( 'Sent by the pixel only', 'flexify-dashboard' ),
			);
		}

		$clicks = array();

		foreach ( (array) ( $summary['ad_clicks']['by_platform'] ?? array() ) as $label => $orders ) {
			$clicks[] = array(
				'label' => (string) $label,
				'orders' => (int) $orders,
			);
		}

		$amount = fn( $key ) => isset( $summary[ $key ] ) && is_numeric( $summary[ $key ] ) ? round( (float) $summary[ $key ], 2 ) : null;

		return array(
			'days' => self::window_days(),
			'filling' => (bool) self::call( self::REPORT_CACHE, 'isFilling', array( 'woo' ) ),
			'total' => $total,
			'tracked' => $tracked,
			'not_tracked' => (int) ( $verdicts['not_tracked'] ?? 0 ),
			'blocked' => (int) ( $verdicts['skipped'] ?? 0 ),
			'attention' => (int) ( $summary['attention'] ?? 0 ),
			'tracked_percent' => $total > 0 ? (int) round( 100 * $tracked / $total ) : 0,
			'currency' => (string) ( $summary['currency'] ?? '' ),
			'value_total' => $amount( 'value_total' ),
			'value_tracked' => $amount( 'value_tracked' ),
			'value_not_tracked' => $amount( 'value_not_tracked' ),
			'platforms' => $platforms,
			'ad_click_orders' => (int) ( $summary['ad_clicks']['orders'] ?? 0 ),
			'ad_clicks' => $clicks,
		);
	}


	/**
	 * Ids of the orders of the report's window with one verdict.
	 *
	 * @since 2.1.0
	 * @param string $verdict One of `VERDICT_FILTERS`.
	 * @return int[]|null Null for an unknown verdict, or when the plugin no longer answers.
	 */
	public static function order_ids( $verdict ) {
		if ( ! in_array( $verdict, self::VERDICT_FILTERS, true ) || ! self::is_available() ) {
			return null;
		}

		$ids = self::call( self::REPORT_CACHE, 'orderIds', array( 'woo', $verdict ) );

		return is_array( $ids ) ? array_values( array_filter( array_map( 'absint', $ids ) ) ) : null;
	}


	/**
	 * What the plugin's box on the order screen shows: the verdict, a row per tag, the visit the
	 * checkout stored and the identifiers sent with the Purchase.
	 *
	 * Identifiers come whole only for who may manage the site, as in the plugin's box; everyone
	 * else gets them shortened (`shortened` says which).
	 *
	 * @since 2.1.0
	 * @param int $order_id Order id.
	 * @return array{verdict: string, sentence: string, refunded: bool, platforms: array<int, array{label: string, pixels: string[], state: string, channel: string, note: string}>, visit: array{present: bool, renewal: bool, first: array{landing: string, source: string, campaign: string}, last: array{landing: string, source: string, campaign: string}, ad_click: string[], browser_time: string}, identifiers: array<string, string>, shortened: bool, profit: string}|null
	 */
	public static function order_report( $order_id ) {
		$box = self::is_available() ? self::call( self::REPORT_ADMIN, 'orderBoxData', array( 'woo', absint( $order_id ) ) ) : null;

		if ( ! is_array( $box ) || ! is_array( $box['report'] ?? null ) || ! isset( $box['report']['verdict'] ) ) {
			return null;
		}

		$report = $box['report'];
		$visit = is_array( $box['visit'] ?? null ) ? $box['visit'] : array();
		$full = ! empty( $box['full_values'] );
		$platforms = array();

		foreach ( (array) ( $report['platforms'] ?? array() ) as $row ) {
			$platforms[] = array(
				'label' => (string) ( $row['label'] ?? '' ),
				'pixels' => array_map( array( __CLASS__, 'shorten' ), array_map( 'strval', (array) ( $row['pixels'] ?? array() ) ) ),
				'state' => (string) ( $row['state'] ?? '' ),
				'channel' => (string) ( $row['channel'] ?? '' ),
				'note' => (string) ( $row['note'] ?? '' ),
			);
		}

		$part = function ( $name ) use ( $visit ) {
			$data = is_array( $visit[ $name ] ?? null ) ? $visit[ $name ] : array();
			$utm = is_array( $data['utm'] ?? null ) ? $data['utm'] : array();

			return array(
				'landing' => (string) ( $data['landing'] ?? '' ),
				'source' => (string) ( $data['source'] ?? '' ),
				'campaign' => $utm ? (string) ( self::call( self::REPORT_ORDER_DATA, 'utmText', array( $utm ) ) ?? implode( ', ', $utm ) ) : '',
			);
		};

		$identifiers = array();

		foreach ( (array) ( $box['identifiers'] ?? array() ) as $key => $value ) {
			if ( is_scalar( $value ) && '' !== (string) $value ) {
				$identifiers[ (string) $key ] = $full ? (string) $value : self::shorten( (string) $value );
			}
		}

		return array(
			'verdict' => (string) $report['verdict'],
			'sentence' => (string) ( self::call( self::REPORT, 'summarySentence', array( $report ) ) ?? '' ),
			'refunded' => ! empty( $report['order']['is_refunded'] ),
			'platforms' => $platforms,
			'visit' => array(
				'present' => ! empty( $visit['present'] ),
				'renewal' => ! empty( $visit['renewal'] ),
				'first' => $part( 'first' ),
				'last' => $part( 'last' ),
				'ad_click' => array_map( 'strval', (array) ( $box['ad_click'] ?? array() ) ),
				'browser_time' => (string) ( $visit['browser_time'] ?? '' ),
			),
			'identifiers' => $identifiers,
			'shortened' => ! $full,
			'profit' => (string) ( $box['extras']['profit']['hint'] ?? '' ),
		);
	}


	/**
	 * A long id cut in the middle, as the plugin shows them: `1049000000003312` is `1049...3312`.
	 *
	 * @since 2.1.0
	 * @param string $value Value.
	 * @return string
	 */
	public static function shorten( $value ) {
		$value = (string) $value;

		return strlen( $value ) > 11 ? substr( $value, 0, 4 ) . '...' . substr( $value, -4 ) : $value;
	}


	/**
	 * Transient that keeps the sales by origin.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const SOURCES_TRANSIENT = 'flexify_dashboard_pys_sources';

	/**
	 * Most orders read for the sales by origin: the newest of the window.
	 *
	 * @since 2.1.0
	 * @var int
	 */
	const SOURCES_LIMIT = 500;


	/**
	 * Where the paid orders of the report's window came from: revenue and orders by traffic
	 * source, by campaign and by landing page.
	 *
	 * The plugin stores the visit with each order (`pys_enrich_data`) and shows it one order at a
	 * time; it has no report across orders in this edition. The visit read here is the one of the
	 * order, falling back to the first when the last is empty. Orders without visit data are
	 * counted and left out of the lists. Kept for fifteen minutes: it reads every order.
	 *
	 * @since 2.1.0
	 * @param bool $fresh Read the orders again.
	 * @return array{days: int, currency: string, orders: int, with_data: int, without_data: int, capped: bool, sources: array, campaigns: array, landings: array}|null
	 */
	public static function sources( $fresh = false ) {
		if ( ! self::is_available() || ! self::has( self::REPORT_ORDER_DATA, 'visit' ) || ! function_exists( 'wc_get_orders' ) ) {
			return null;
		}

		$cached = $fresh ? false : get_transient( self::SOURCES_TRANSIENT );

		if ( is_array( $cached ) ) {
			return $cached;
		}

		$days = self::window_days();
		$currency = get_woocommerce_currency();
		$ids = wc_get_orders( array(
			'type' => 'shop_order',
			'status' => array_map( fn( $status ) => 'wc-' . $status, wc_get_is_paid_statuses() ),
			'date_created' => '>' . ( time() - $days * DAY_IN_SECONDS ),
			'orderby' => 'date',
			'order' => 'DESC',
			'limit' => self::SOURCES_LIMIT + 1,
			'return' => 'ids',
		) );
		$capped = count( $ids ) > self::SOURCES_LIMIT;
		$ids = array_slice( $ids, 0, self::SOURCES_LIMIT );
		$groups = array( 'sources' => array(), 'campaigns' => array(), 'landings' => array() );
		$with_data = 0;

		foreach ( $ids as $id ) {
			$visit = self::call( self::REPORT_ORDER_DATA, 'visit', array( 'woo', $id ) );

			if ( ! is_array( $visit ) || empty( $visit['present'] ) || ! empty( $visit['renewal'] ) ) {
				continue;
			}

			$order = wc_get_order( $id );

			if ( ! $order ) {
				continue;
			}

			++$with_data;

			// Amounts in another currency cannot be added to the store's: the order still counts.
			$revenue = $order->get_currency() === $currency ? (float) $order->get_total() : 0.0;
			$read = function ( $field ) use ( $visit ) {
				foreach ( array( 'last', 'first' ) as $part ) {
					$value = $visit[ $part ][ $field ] ?? '';

					if ( $value ) {
						return $value;
					}
				}

				return '';
			};
			$utm = (array) $read( 'utm' );
			$landing = (string) $read( 'landing' );
			$path = $landing ? (string) ( self::call( self::REPORT_ORDER_DATA, 'path', array( $landing ) ) ?? $landing ) : '';
			$labels = array(
				'sources' => (string) $read( 'source' ) ?: __( 'Direct', 'flexify-dashboard' ),
				'campaigns' => isset( $utm['utm_campaign'] ) ? (string) $utm['utm_campaign'] : '',
				'landings' => $path,
			);

			foreach ( $labels as $group => $label ) {
				if ( '' === $label ) {
					continue;
				}

				$groups[ $group ][ $label ] = $groups[ $group ][ $label ] ?? array( 'orders' => 0, 'revenue' => 0.0 );
				++$groups[ $group ][ $label ]['orders'];
				$groups[ $group ][ $label ]['revenue'] += $revenue;
			}
		}

		$rank = function ( array $group ) {
			$rows = array();

			foreach ( $group as $label => $totals ) {
				$rows[] = array(
					'label' => (string) $label,
					'orders' => $totals['orders'],
					'revenue' => round( $totals['revenue'], wc_get_price_decimals() ),
					/* translators: %d: number of orders */
					'detail' => sprintf( _n( '%d order', '%d orders', $totals['orders'], 'flexify-dashboard' ), $totals['orders'] ),
				);
			}

			usort( $rows, fn( $a, $b ) => array( $b['revenue'], $b['orders'] ) <=> array( $a['revenue'], $a['orders'] ) );

			return array_slice( $rows, 0, 20 );
		};

		$data = array(
			'days' => $days,
			'currency' => $currency,
			'orders' => count( $ids ),
			'with_data' => $with_data,
			'without_data' => count( $ids ) - $with_data,
			'capped' => $capped,
			'sources' => $rank( $groups['sources'] ),
			'campaigns' => $rank( $groups['campaigns'] ),
			'landings' => $rank( $groups['landings'] ),
		);

		set_transient( self::SOURCES_TRANSIENT, $data, 15 * MINUTE_IN_SECONDS );

		return $data;
	}


	/**
	 * May the current user send themselves the summary e-mail? The plugin asks both capabilities
	 * of whoever presses its own "Send test" button.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	public static function can_send_summary() {
		return self::can_view_reports() && self::can_view_settings() && self::has( self::REPORT_EMAIL, 'sendSummary' );
	}


	/**
	 * Send the purchase summary e-mail to the current user, as a test: it goes out even without
	 * purchases, for the period the plugin's settings ask (the last week or the last 30 days).
	 *
	 * Like the plugin's own "Send test" button, it never goes to the address of the settings: a
	 * test is for whoever asked.
	 *
	 * @since 2.1.0
	 * @return string|null The address it went to; an empty string when the site could not send it;
	 *                     null when the plugin no longer offers the e-mail.
	 */
	public static function send_test_summary() {
		$recipient = (string) wp_get_current_user()->user_email;

		if ( ! self::is_available() || ! self::has( self::REPORT_EMAIL, 'sendSummary' ) || ! is_email( $recipient ) ) {
			return null;
		}

		$period = 'month' === self::call( self::REPORT_EMAIL, 'period' ) ? 'month' : 'week';
		$sent = self::call( self::REPORT_EMAIL, 'sendSummary', array( $recipient, $period, true ) );

		if ( null === $sent ) {
			return null;
		}

		return (int) $sent > 0 ? $recipient : '';
	}


	/**
	 * How the tracking is set up, one line per part that applies to this site.
	 *
	 * The plugin's audit answers a status per part, with notes written for an AI assistant. Only
	 * the statuses and the facts are kept; the sentences are written here. A part that does not
	 * apply (no GTM container, no custom event) is left out instead of being shown as a problem.
	 *
	 * @since 2.1.0
	 * @return array<int, array{id: string, label: string, ok: bool, hint: string}>|null
	 */
	public static function audit() {
		$audit = self::is_available() && self::has( self::AUDIT, 'execute' ) ? self::call( self::AUDIT, 'execute', array( array() ) ) : null;

		if ( ! is_array( $audit ) || ! is_array( $audit['summary'] ?? null ) ) {
			return null;
		}

		$labels = array(
			'pixels' => __( 'Tags', 'flexify-dashboard' ),
			'capi' => __( 'Conversion APIs', 'flexify-dashboard' ),
			'woo_events' => __( 'WooCommerce events', 'flexify-dashboard' ),
			'custom_events' => __( 'Custom events', 'flexify-dashboard' ),
			'automatic_events' => __( 'Automatic events', 'flexify-dashboard' ),
			'gtm' => __( 'Google Tag Manager', 'flexify-dashboard' ),
		);
		$checks = array();

		foreach ( $labels as $id => $label ) {
			$status = (string) ( $audit['summary'][ $id ] ?? 'not_active' );
			$detail = is_array( $audit['detail'][ $id ] ?? null ) ? $audit['detail'][ $id ] : array();

			// Not on this site: nothing to check, and nothing wrong.
			if ( in_array( $status, array( 'not_active', 'not_configured' ), true ) ) {
				continue;
			}

			$ok = in_array( $status, array( 'ok', 'active' ), true );

			$checks[] = array(
				'id' => $id,
				'label' => $label,
				'ok' => $ok,
				'hint' => $ok ? '' : self::audit_hint( $id, $detail ),
			);
		}

		return $checks;
	}


	/**
	 * What is wrong with one part of the tracking, from the facts of the plugin's audit.
	 *
	 * @since 2.1.0
	 * @param string $id Part of the audit.
	 * @param array  $detail Its facts.
	 * @return string
	 */
	private static function audit_hint( $id, array $detail ) {
		switch ( $id ) {
			case 'pixels':
				$off = array_map( array( __CLASS__, 'platform_label' ), array_keys( (array) ( $detail['disabled'] ?? array() ) ) );

				return $off
					/* translators: %s: list of tags, e.g. "Meta, GA4" */
					? sprintf( __( 'Configured but switched off: %s.', 'flexify-dashboard' ), implode( ', ', $off ) )
					: __( 'No tag has an ID yet, so nothing is sent.', 'flexify-dashboard' );

			case 'capi':
				$lines = array();

				foreach ( $detail as $platform => $entry ) {
					$facts = is_array( $entry['detail'] ?? null ) ? $entry['detail'] : array();

					if ( 'warning' !== ( $entry['status'] ?? '' ) ) {
						continue;
					}

					if ( 'missing' === ( $facts['token'] ?? '' ) ) {
						$problem = __( 'no API token saved', 'flexify-dashboard' );
					} elseif ( 'missing' === ( $facts['ad_account_id'] ?? '' ) ) {
						$problem = __( 'no ad account ID saved', 'flexify-dashboard' );
					} elseif ( empty( $facts['capi_enabled'] ) ) {
						$problem = __( 'server delivery is off', 'flexify-dashboard' );
					} else {
						$problem = __( 'validation only, events are discarded', 'flexify-dashboard' );
					}

					$lines[] = self::platform_label( $platform ) . ': ' . $problem;
				}

				return $lines ? implode( '. ', $lines ) . '.' : '';

			case 'woo_events':
				$events = array_map( array( __CLASS__, 'event_label' ), (array) ( $detail['disabled_funnel_events'] ?? array() ) );

				/* translators: %s: list of events, e.g. "Purchase, Add to cart" */
				return $events ? sprintf( __( 'Switched off: %s.', 'flexify-dashboard' ), implode( ', ', $events ) ) : '';

			case 'custom_events':
				if ( isset( $detail['feature_enabled'] ) && ! $detail['feature_enabled'] ) {
					return __( 'Custom events are switched off: none of them fires.', 'flexify-dashboard' );
				}

				$orphans = count( (array) ( $detail['without_triggers'] ?? array() ) );

				/* translators: %d: number of events */
				return $orphans ? sprintf( _n( '%d event has no trigger and can never fire.', '%d events have no trigger and can never fire.', $orphans, 'flexify-dashboard' ), $orphans ) : '';
		}

		return '';
	}


	/**
	 * Name of a tag, as the plugin's report writes it.
	 *
	 * @since 2.1.0
	 * @param string $platform Tag slug, from the report or from the audit.
	 * @return string
	 */
	public static function platform_label( $platform ) {
		$labels = array(
			'facebook' => 'Meta',
			'ga' => 'GA4',
			'google_analytics' => 'GA4',
			'gtm' => 'Google Tag Manager',
			'pinterest' => 'Pinterest',
			'openai' => 'OpenAI',
			'bing' => 'Bing',
			'reddit' => 'Reddit',
		);

		return $labels[ $platform ] ?? ucfirst( (string) $platform );
	}


	/**
	 * Name of a store event from its switch: `woo_add_to_cart_enabled` is "Add to cart".
	 *
	 * @since 2.1.0
	 * @param string $option Option of the event's switch.
	 * @return string
	 */
	private static function event_label( $option ) {
		$labels = array(
			'view_content' => __( 'View product', 'flexify-dashboard' ),
			'view_category' => __( 'View category', 'flexify-dashboard' ),
			'add_to_cart' => __( 'Add to cart', 'flexify-dashboard' ),
			'initiate_checkout' => __( 'Start checkout', 'flexify-dashboard' ),
			'purchase' => __( 'Purchase', 'flexify-dashboard' ),
			'view_cart' => __( 'View cart', 'flexify-dashboard' ),
			'remove_from_cart' => __( 'Remove from cart', 'flexify-dashboard' ),
		);
		$event = preg_replace( '/^woo_|_enabled$/', '', (string) $option );

		return $labels[ $event ] ?? ucfirst( str_replace( '_', ' ', $event ) );
	}


	/**
	 * Days the report keeps, from the plugin.
	 *
	 * @since 2.1.0
	 * @return int
	 */
	public static function window_days() {
		$constant = self::REPORT_CACHE . '::WINDOW_DAYS';

		return defined( $constant ) ? (int) constant( $constant ) : self::WINDOW_DAYS;
	}


	/**
	 * Does a class of the plugin still have a public static method?
	 *
	 * @since 2.1.0
	 * @param string $class_name Class.
	 * @param string $method Method.
	 * @return bool
	 */
	protected static function has( $class_name, $method ) {
		return class_exists( $class_name ) && is_callable( array( $class_name, $method ) );
	}


	/**
	 * Call into the plugin, answering null when the method is gone or throws.
	 *
	 * Output is swallowed: a notice printed by the plugin would break the JSON of the route that
	 * asked.
	 *
	 * @since 2.1.0
	 * @param string $class_name Class.
	 * @param string $method Method.
	 * @param array  $args Arguments.
	 * @return mixed
	 */
	protected static function call( $class_name, $method, array $args = array() ) {
		if ( ! self::has( $class_name, $method ) ) {
			return null;
		}

		ob_start();

		try {
			$result = call_user_func_array( array( $class_name, $method ), $args );
		} catch ( \Throwable $error ) {
			$result = null;
		}

		ob_end_clean();

		return $result;
	}
}
