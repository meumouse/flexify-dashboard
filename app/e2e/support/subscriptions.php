<?php
/**
 * End-to-end fixtures of the subscription screens (WooCommerce Subscriptions), run through WP-CLI:
 *
 *   wp eval-file wp-content/plugins/flexify-dashboard/app/e2e/support/subscriptions.php <command> [args]
 *
 * Commands:
 *   data on       create a subscription product, a subscriber and three subscriptions paid by hand, with
 *                 known dates: one active (with a renewal order), one on hold, one pending cancellation
 *   data off      delete what `data on` created and put the options it changed back
 *   get <id>      print a subscription: status, dates, period, related orders, payment, note, billing city
 *   coupon <code> print a coupon's discount type and the number of payments a recurring discount lasts
 *   plans         print the storewide subscription plans
 *   site copy|live make the site look like a copy of another store, or put its address back
 *   plugin on|off activate or deactivate WooCommerce Subscriptions, printing whether it is active
 *
 * Every subscription is manual, so nothing the specs do can charge anyone. Kept apart from
 * fixtures.php, which other specs share: these only matter to the subscription specs.
 */

defined( 'ABSPATH' ) || exit;

const FLEXIFY_DASHBOARD_E2E_SUBS_PLUGIN = 'woocommerce-subscriptions/woocommerce-subscriptions.php';
const FLEXIFY_DASHBOARD_E2E_SUBS_BACKUP = 'flexify_dashboard_e2e_subscriptions_backup';
const FLEXIFY_DASHBOARD_E2E_SUBS_MARK = '_flexify_dashboard_e2e';
const FLEXIFY_DASHBOARD_E2E_SUBS_EMAIL = 'e2e-assinante@example.test';

/**
 * Print the answer as the last line, where the test helper looks for it.
 *
 * @param array $data Answer.
 */
function flexify_dashboard_e2e_subs_out( array $data ): void {
	echo "\n" . wp_json_encode( $data ) . "\n";
}

/**
 * Options `data on` changes.
 *
 * @return string[]
 */
function flexify_dashboard_e2e_subs_options(): array {
	return array(
		'woocommerce_subscriptions_enable_simple_subscription',
		// The settings spec turns suspensions on.
		'woocommerce_subscriptions_max_customer_suspensions',
		// The plans spec adds a storewide plan.
		'wcsatt_subscribe_to_cart_schemes',
	);
}

/**
 * Delete what a previous `data on` created and put the options back.
 */
function flexify_dashboard_e2e_subs_delete(): void {
	$orders = wc_get_orders(
		array(
			'type' => array( 'shop_subscription', 'shop_order' ),
			'status' => 'any',
			'limit' => -1,
			'meta_key' => FLEXIFY_DASHBOARD_E2E_SUBS_MARK, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_key
		)
	);

	foreach ( $orders as $order ) {
		$order->delete( true );
	}

	$products = get_posts(
		array(
			'post_type' => 'product',
			'post_status' => 'any',
			'numberposts' => -1,
			'fields' => 'ids',
			'meta_key' => FLEXIFY_DASHBOARD_E2E_SUBS_MARK, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_key
		)
	);

	foreach ( $products as $product_id ) {
		wp_delete_post( $product_id, true );
	}

	// The coupon the coupons spec creates.
	$coupon_id = wc_get_coupon_id_by_code( 'e2e-assinatura' );

	if ( $coupon_id ) {
		wp_delete_post( $coupon_id, true );
	}

	$user = get_user_by( 'email', FLEXIFY_DASHBOARD_E2E_SUBS_EMAIL );

	if ( $user ) {
		// The subscriptions the specs created for the subscriber, which carry no mark.
		foreach ( wcs_get_users_subscriptions( $user->ID ) as $subscription ) {
			$subscription->delete( true );
		}

		require_once ABSPATH . 'wp-admin/includes/user.php';
		wp_delete_user( $user->ID );
	}

	$backup = get_option( FLEXIFY_DASHBOARD_E2E_SUBS_BACKUP );

	if ( is_array( $backup ) ) {
		foreach ( $backup as $name => $value ) {
			false === $value ? delete_option( $name ) : update_option( $name, $value );
		}

		delete_option( FLEXIFY_DASHBOARD_E2E_SUBS_BACKUP );
	}
}

/**
 * A subscription of the subscriber to the product, paid by hand, started a month ago.
 *
 * @param WC_Product $product Subscription product.
 * @param int $customer_id Subscriber.
 * @param string $status Status to leave it in.
 * @return WC_Subscription
 */
function flexify_dashboard_e2e_subs_create( WC_Product $product, int $customer_id, string $status ): WC_Subscription {
	$start = gmdate( 'Y-m-d H:i:s', strtotime( '-1 month' ) );
	$subscription = wcs_create_subscription(
		array(
			'customer_id' => $customer_id,
			'billing_period' => 'month',
			'billing_interval' => 1,
			'start_date' => $start,
			'date_created' => $start,
		)
	);

	if ( is_wp_error( $subscription ) ) {
		WP_CLI::error( $subscription->get_error_message() );
	}

	$address = array(
		'first_name' => 'E2E',
		'last_name' => 'Assinante',
		'email' => FLEXIFY_DASHBOARD_E2E_SUBS_EMAIL,
		'address_1' => 'Rua das Assinaturas, 10',
		'city' => 'Curitiba',
		'state' => 'PR',
		'postcode' => '80000-000',
		'country' => 'BR',
	);

	$subscription->set_address( $address, 'billing' );
	$subscription->set_address( $address, 'shipping' );
	$subscription->add_product( $product, 1 );
	$subscription->set_requires_manual_renewal( true );
	$subscription->update_meta_data( FLEXIFY_DASHBOARD_E2E_SUBS_MARK, '1' );
	$subscription->calculate_totals();
	$subscription->save();

	$subscription->update_dates( array( 'next_payment' => gmdate( 'Y-m-d H:i:s', strtotime( '+5 days' ) ) ) );
	$subscription->update_status( 'active' );

	if ( 'active' !== $status ) {
		$subscription->update_status( $status );
	}

	return wcs_get_subscription( $subscription->get_id() );
}

/**
 * Create the subscriptions the specs read.
 *
 * @return array Ids.
 */
function flexify_dashboard_e2e_subs_data(): array {
	update_option(
		FLEXIFY_DASHBOARD_E2E_SUBS_BACKUP,
		array_combine( flexify_dashboard_e2e_subs_options(), array_map( 'get_option', flexify_dashboard_e2e_subs_options() ) ),
		false
	);

	update_option( 'woocommerce_subscriptions_enable_simple_subscription', 'yes' );

	// The plugin's "subscription plans" welcome tour opens over the subscriptions list and Analytics
	// until the person dismisses it; the specs' admin has seen it.
	$e2e_admin = get_user_by( 'login', 'fd_e2e_admin' );

	if ( $e2e_admin ) {
		$dismissed = (array) get_user_meta( $e2e_admin->ID, 'wcsatt_dismissed_notices', true );

		if ( ! in_array( 'welcome_subscription_plans', $dismissed, true ) ) {
			update_user_meta( $e2e_admin->ID, 'wcsatt_dismissed_notices', array_values( array_filter( array_merge( $dismissed, array( 'welcome_subscription_plans' ) ) ) ) );
		}
	}

	$product = new WC_Product_Subscription();
	// Not "E2E …": the store fixture deletes every product whose name starts that way.
	$product->set_name( 'Assinatura Mensal E2E' );
	$product->set_sku( 'E2E-SUB-M' );
	$product->set_regular_price( '49.90' );
	$product->set_status( 'publish' );
	$product->update_meta_data( '_subscription_price', '49.90' );
	$product->update_meta_data( '_subscription_period', 'month' );
	$product->update_meta_data( '_subscription_period_interval', '1' );
	$product->update_meta_data( '_subscription_length', '0' );
	$product->update_meta_data( FLEXIFY_DASHBOARD_E2E_SUBS_MARK, '1' );
	$product->save();

	$customer_id = wc_create_new_customer( FLEXIFY_DASHBOARD_E2E_SUBS_EMAIL, 'e2e-assinante', wp_generate_password(), array( 'first_name' => 'E2E', 'last_name' => 'Assinante' ) );

	if ( is_wp_error( $customer_id ) ) {
		WP_CLI::error( $customer_id->get_error_message() );
	}

	$active = flexify_dashboard_e2e_subs_create( $product, $customer_id, 'active' );
	$on_hold = flexify_dashboard_e2e_subs_create( $product, $customer_id, 'on-hold' );
	$pending_cancel = flexify_dashboard_e2e_subs_create( $product, $customer_id, 'pending-cancel' );

	$renewal = wcs_create_renewal_order( $active );

	if ( is_wp_error( $renewal ) ) {
		WP_CLI::error( $renewal->get_error_message() );
	}

	$renewal->update_meta_data( FLEXIFY_DASHBOARD_E2E_SUBS_MARK, '1' );
	$renewal->set_status( 'completed' );
	$renewal->save();

	return array(
		'product' => $product->get_id(),
		'customer' => $customer_id,
		'subscriptions' => array(
			'active' => $active->get_id(),
			'on_hold' => $on_hold->get_id(),
			'pending_cancel' => $pending_cancel->get_id(),
		),
		'renewal' => $renewal->get_id(),
	);
}

$flexify_dashboard_e2e_subs_command = $args[0] ?? '';
$flexify_dashboard_e2e_subs_on = 'on' === ( $args[1] ?? '' );

switch ( $flexify_dashboard_e2e_subs_command ) {
	case 'data':
		if ( ! function_exists( 'wcs_create_subscription' ) ) {
			flexify_dashboard_e2e_subs_out( array( 'active' => false ) );
			break;
		}

		flexify_dashboard_e2e_subs_delete();
		flexify_dashboard_e2e_subs_out( $flexify_dashboard_e2e_subs_on ? array_merge( array( 'active' => true ), flexify_dashboard_e2e_subs_data() ) : array( 'active' => true, 'deleted' => true ) );
		break;

	case 'get':
		$flexify_dashboard_e2e_subscription = function_exists( 'wcs_get_subscription' ) ? wcs_get_subscription( (int) ( $args[1] ?? 0 ) ) : false;

		flexify_dashboard_e2e_subs_out(
			$flexify_dashboard_e2e_subscription
				? array(
					'status' => $flexify_dashboard_e2e_subscription->get_status(),
					'next_payment' => $flexify_dashboard_e2e_subscription->get_date( 'next_payment' ),
					'end' => $flexify_dashboard_e2e_subscription->get_date( 'end' ),
					'billing_interval' => (int) $flexify_dashboard_e2e_subscription->get_billing_interval(),
					'billing_period' => $flexify_dashboard_e2e_subscription->get_billing_period(),
					'orders' => array_values( array_map( 'intval', $flexify_dashboard_e2e_subscription->get_related_orders( 'ids' ) ) ),
					'payment_method' => $flexify_dashboard_e2e_subscription->get_payment_method(),
					'manual' => $flexify_dashboard_e2e_subscription->is_manual(),
					'customer_note' => $flexify_dashboard_e2e_subscription->get_customer_note(),
					'billing_city' => $flexify_dashboard_e2e_subscription->get_billing_city(),
				)
				: array( 'status' => '' )
		);
		break;

	case 'coupon':
		$flexify_dashboard_e2e_coupon = new WC_Coupon( wc_get_coupon_id_by_code( (string) ( $args[1] ?? '' ) ) );

		flexify_dashboard_e2e_subs_out(
			array(
				'type' => $flexify_dashboard_e2e_coupon->get_id() ? $flexify_dashboard_e2e_coupon->get_discount_type() : '',
				'payments' => $flexify_dashboard_e2e_coupon->get_meta( '_wcs_number_payments' ),
			)
		);
		break;

	case 'plans':
		flexify_dashboard_e2e_subs_out( array( 'plans' => array_values( (array) get_option( 'wcsatt_subscribe_to_cart_schemes', array() ) ) ) );
		break;

	case 'site':
		// `site copy` makes this site look like a copy of another store; `site live` puts the address back.
		$flexify_dashboard_e2e_site_backup = 'flexify_dashboard_e2e_subscriptions_siteurl';

		if ( $flexify_dashboard_e2e_subs_on || 'copy' === ( $args[1] ?? '' ) ) {
			if ( false === get_option( $flexify_dashboard_e2e_site_backup ) ) {
				update_option( $flexify_dashboard_e2e_site_backup, (string) get_option( 'wc_subscriptions_siteurl', '' ), false );
			}

			update_option( 'wc_subscriptions_siteurl', 'https://loja-ao-_[wc_subscriptions_siteurl]_vivo.example' );
		} elseif ( false !== get_option( $flexify_dashboard_e2e_site_backup ) ) {
			update_option( 'wc_subscriptions_siteurl', get_option( $flexify_dashboard_e2e_site_backup ) );
			delete_option( $flexify_dashboard_e2e_site_backup );
		}

		flexify_dashboard_e2e_subs_out( array( 'duplicate' => class_exists( 'WCS_Staging' ) && WCS_Staging::is_duplicate_site() ) );
		break;

	case 'plugin':
		require_once ABSPATH . 'wp-admin/includes/plugin.php';

		if ( $flexify_dashboard_e2e_subs_on && ! is_plugin_active( FLEXIFY_DASHBOARD_E2E_SUBS_PLUGIN ) ) {
			activate_plugin( FLEXIFY_DASHBOARD_E2E_SUBS_PLUGIN, '', false, true );
		}

		if ( ! $flexify_dashboard_e2e_subs_on && is_plugin_active( FLEXIFY_DASHBOARD_E2E_SUBS_PLUGIN ) ) {
			deactivate_plugins( FLEXIFY_DASHBOARD_E2E_SUBS_PLUGIN, true );
		}

		flexify_dashboard_e2e_subs_out( array( 'active' => is_plugin_active( FLEXIFY_DASHBOARD_E2E_SUBS_PLUGIN ) ) );
		break;

	default:
		WP_CLI::error( 'Unknown command: ' . $flexify_dashboard_e2e_subs_command );
}
