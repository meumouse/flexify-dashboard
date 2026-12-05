<?php
/**
 * End-to-end fixtures of the PixelYourSite integration, run through WP-CLI:
 *
 *   wp eval-file wp-content/plugins/flexify-dashboard/app/e2e/support/pixelyoursite.php <command> [args]
 *
 * Commands:
 *   data on    give the Meta tag an ID of the specs' own and create two orders: one whose thank-you
 *              page sent the Purchase (with the visit PixelYourSite stores) and one that never did
 *   data off   delete those orders and put the tag's settings back
 *   check      print whether the integration reads this site's PixelYourSite
 *
 * PixelYourSite is not installed by the specs: without it `data on` answers `available: false` and
 * the specs skip. Every command prints one JSON line.
 */

use MeuMouse\Flexify_Dashboard\Integrations\PixelYourSite\Adapter;

defined( 'ABSPATH' ) || exit;

const FLEXIFY_DASHBOARD_E2E_PYS_BACKUP = 'flexify_dashboard_e2e_pys_backup';
const FLEXIFY_DASHBOARD_E2E_PYS_MARK   = '_flexify_dashboard_e2e_pys';
const FLEXIFY_DASHBOARD_E2E_PYS_PIXEL  = '1111111111111111';

/**
 * Print the answer as the last line, where the test helper looks for it.
 *
 * @param array $data Answer.
 */
function flexify_dashboard_e2e_pys_out( array $data ): void {
	echo "\n" . wp_json_encode( $data ) . "\n";
}

/**
 * Does the integration read the PixelYourSite of this site?
 *
 * @return bool
 */
function flexify_dashboard_e2e_pys_available(): bool {
	return class_exists( Adapter::class ) && Adapter::is_available();
}

/**
 * The Meta tag of PixelYourSite, or null.
 *
 * @return object|null
 */
function flexify_dashboard_e2e_pys_meta_tag() {
	$tag = function_exists( '\PixelYourSite\PYS' ) ? \PixelYourSite\PYS()->getRegisteredPixel( 'facebook' ) : null;

	return is_object( $tag ) && method_exists( $tag, 'updateOptions' ) ? $tag : null;
}

/**
 * Forget what the dashboard widget of PixelYourSite counted: it is kept for an hour.
 */
function flexify_dashboard_e2e_pys_forget_summary(): void {
	delete_transient( 'pys_purchase_report_widget' );
	// The panel's own sales by origin, read from the same orders.
	delete_transient( 'flexify_dashboard_pys_sources' );
}

/**
 * Delete the orders of the specs and put the Meta tag back as it was.
 */
function flexify_dashboard_e2e_pys_off(): void {
	if ( function_exists( 'wc_get_orders' ) ) {
		$orders = wc_get_orders(
			array(
				'limit'    => -1,
				'status'   => 'any',
				'meta_key' => FLEXIFY_DASHBOARD_E2E_PYS_MARK, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- test fixture.
			)
		);

		foreach ( $orders as $order ) {
			$order->delete( true );
		}
	}

	$backup = get_option( FLEXIFY_DASHBOARD_E2E_PYS_BACKUP );
	$tag    = flexify_dashboard_e2e_pys_meta_tag();

	if ( is_array( $backup ) && $tag ) {
		$tag->updateOptions(
			array(
				'pixel_id' => (array) $backup['pixel_id'],
				'enabled'  => (bool) $backup['enabled'],
			)
		);
	}

	delete_option( FLEXIFY_DASHBOARD_E2E_PYS_BACKUP );
	flexify_dashboard_e2e_pys_forget_summary();
}

/**
 * Create one order of the specs.
 *
 * @param bool $tracked Did its thank-you page send the Purchase?
 * @return int Order id.
 */
function flexify_dashboard_e2e_pys_order( bool $tracked ): int {
	$order = wc_create_order(
		array(
			'status'      => 'processing',
			'created_via' => 'checkout',
		)
	);

	$order->set_billing_first_name( 'E2E' );
	$order->set_billing_last_name( $tracked ? 'Tracked' : 'Untracked' );
	$order->set_billing_email( $tracked ? 'e2e-tracked@example.com' : 'e2e-untracked@example.com' );
	$order->set_currency( get_woocommerce_currency() );
	$order->set_total( $tracked ? 150 : 90 );
	$order->update_meta_data( FLEXIFY_DASHBOARD_E2E_PYS_MARK, 1 );

	if ( $tracked ) {
		$order->update_meta_data( '_pys_purchase_event_fired', true );
		// As the checkout stores it: pairs joined by "|", "undefined" where the browser had nothing.
		$order->update_meta_data(
			'pys_enrich_data',
			array(
				'pys_landing'      => home_url( '/e2e-landing/' ),
				'pys_source'       => 'google.com',
				'pys_utm'          => 'utm_source:google|utm_medium:cpc|utm_campaign:E2E+Spring|utm_content:undefined|utm_term:undefined',
				'pys_utm_id'       => 'fbadid:undefined|gadid:undefined|padid:undefined|bingid:undefined',
				'last_pys_landing' => home_url( '/e2e-offer/' ),
				'last_pys_source'  => 'instagram.com',
				'last_pys_utm'     => 'utm_source:instagram|utm_medium:social|utm_campaign:E2E+Spring|utm_content:undefined|utm_term:undefined',
				'last_pys_utm_id'  => 'fbadid:undefined|gadid:undefined|padid:undefined|bingid:undefined',
				'pys_browser_time' => '10-11|Friday|December',
			)
		);
		$order->update_meta_data(
			'pys_fb_cookie',
			array(
				'fbp' => 'fb.1.1700000000000.1234567890',
				'fbc' => 'fb.1.1700000000000.E2EClickId',
			)
		);
	}

	$order->save();

	// The plugin writes its row at the end of the request; the specs read it right away.
	if ( is_callable( array( '\PixelYourSite\PurchaseReportCache', 'refresh' ) ) ) {
		\PixelYourSite\PurchaseReportCache::refresh( 'woo', $order->get_id() );
	}

	return $order->get_id();
}

$args = isset( $args ) && is_array( $args ) ? $args : array();

switch ( $args[0] ?? '' ) {
	case 'data':
		flexify_dashboard_e2e_pys_off();

		if ( 'on' !== ( $args[1] ?? '' ) ) {
			flexify_dashboard_e2e_pys_out( array( 'ok' => true ) );
			break;
		}

		$tag = flexify_dashboard_e2e_pys_meta_tag();

		if ( ! flexify_dashboard_e2e_pys_available() || ! $tag ) {
			flexify_dashboard_e2e_pys_out( array( 'available' => false ) );
			break;
		}

		add_option(
			FLEXIFY_DASHBOARD_E2E_PYS_BACKUP,
			array(
				'pixel_id' => (array) $tag->getOption( 'pixel_id' ),
				'enabled'  => (bool) $tag->getOption( 'enabled' ),
			)
		);
		$tag->updateOptions(
			array(
				'pixel_id' => array( FLEXIFY_DASHBOARD_E2E_PYS_PIXEL ),
				'enabled'  => true,
			)
		);

		$tracked   = flexify_dashboard_e2e_pys_order( true );
		$untracked = flexify_dashboard_e2e_pys_order( false );

		flexify_dashboard_e2e_pys_forget_summary();
		flexify_dashboard_e2e_pys_out(
			array(
				'available' => true,
				'tracked'   => $tracked,
				'untracked' => $untracked,
				'pixel'     => FLEXIFY_DASHBOARD_E2E_PYS_PIXEL,
				'orders'    => \MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce::is_hpos_enabled() ? 'admin.php?page=wc-orders' : 'edit.php?post_type=shop_order',
			)
		);
		break;

	case 'check':
		flexify_dashboard_e2e_pys_out( array( 'available' => flexify_dashboard_e2e_pys_available() ) );
		break;
}
