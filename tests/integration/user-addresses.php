<?php
/**
 * Integration test of the account phone (`wp/v2/users` → `phone`) and of `users/{id}/addresses`.
 *
 * Usage: wp eval-file wp-content/plugins/flexify-dashboard/tests/integration/user-addresses.php
 * Needs WooCommerce active. Runs inside a database transaction that is rolled back at the end.
 */

defined( 'ABSPATH' ) || exit;

global $wpdb;
wp_set_current_user( 1 );

// The Activity Log queue is written on shutdown, after the rollback, so keep it off during the test.
add_filter(
	'option_' . MeuMouse\Flexify_Dashboard\Activity\ActivityDatabase::SETTINGS_OPTION,
	function ( $settings ) {
		$settings = is_array( $settings ) ? $settings : array();
		$settings['enable_activity_logger'] = false;

		return $settings;
	},
	PHP_INT_MAX
);

// What Brazilian Market on WooCommerce does: a field of its own in the billing address.
add_filter(
	'woocommerce_billing_fields',
	function ( $fields ) {
		$fields['billing_cpf'] = array( 'label' => 'CPF <abbr class="required">*</abbr>', 'required' => true, 'class' => array( 'form-row-first' ), 'priority' => 23 );

		return $fields;
	}
);

$wpdb->query( 'START TRANSACTION' );

$pass = 0;
$fail = 0;
$check = function ( $label, $actual, $expected ) use ( &$pass, &$fail ) {
	$ok = $actual === $expected;
	$ok ? $pass++ : $fail++;
	echo ( $ok ? '  PASS ' : '  FAIL ' ) . $label . ' => ' . ( is_scalar( $actual ) ? var_export( $actual, true ) : wp_json_encode( $actual ) ) . "\n";
};

$call = function ( $method, $route, $body = null, $query = array() ) {
	$request = new WP_REST_Request( $method, $route );
	$request->set_query_params( $query );

	if ( null !== $body ) {
		$request->set_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $body ) );
	}

	return rest_do_request( $request );
};

$field = function ( $address, $key ) {
	foreach ( $address['fields'] as $item ) {
		if ( $item['key'] === $key ) {
			return $item;
		}
	}

	return null;
};

$member = wp_insert_user( array( 'user_login' => 'fd_address_member', 'user_email' => 'address-member@example.test', 'user_pass' => wp_generate_password(), 'role' => 'customer' ) );
$base = "/flexify-dashboard/v1/users/{$member}/addresses";

// Phone.
update_user_meta( $member, 'billing_phone', '11999990000' );
$user = $call( 'GET', "/wp/v2/users/{$member}", null, array( 'context' => 'edit' ) )->get_data();
$check( 'with no account phone, the billing one is shown', $user['phone'], '11999990000' );

$saved = $call( 'POST', "/wp/v2/users/{$member}", array( 'phone' => '+55 (11) 96123-4567' ), array( 'context' => 'edit' ) );
$check( 'the phone is saved with the user', $saved->get_status() . ':' . $saved->get_data()['phone'], '200:+5511961234567' );
$check( 'under user_phone, in international form', get_user_meta( $member, 'user_phone', true ), '+5511961234567' );
$check( 'a number too short is refused', $call( 'POST', "/wp/v2/users/{$member}", array( 'phone' => '12345' ) )->get_status(), 400 );

$call( 'POST', "/wp/v2/users/{$member}", array( 'phone' => '' ) );
$user = $call( 'GET', "/wp/v2/users/{$member}", null, array( 'context' => 'edit' ) )->get_data();
$check( 'a removed number stays removed', $user['phone'], '' );
$check( 'and is not shown outside the edit context', array_key_exists( 'phone', $call( 'GET', "/wp/v2/users/{$member}" )->get_data() ), false );

// Addresses.
$addresses = $call( 'GET', $base )->get_data();
$check( 'billing comes first', $addresses[0]['type'], 'billing' );
$check( 'with the field another plugin added, its label as text', $field( $addresses[0], 'billing_cpf' )['label'], 'CPF *' );
$check( 'and the country as a list that reloads the form', array( $field( $addresses[0], 'billing_country' )['type'], $field( $addresses[0], 'billing_country' )['reload'] ), array( 'select', true ) );

$brazil = $call( 'GET', "{$base}/billing", null, array( 'country' => 'BR' ) )->get_data();
$check( 'another country brings its own states', count( $field( $brazil, 'billing_state' )['options'] ) > 20, true );

$written = $call(
	'POST',
	"{$base}/billing",
	array( 'billing_country' => 'BR', 'billing_first_name' => 'Ana', 'billing_postcode' => '01310100', 'billing_state' => 'SP', 'billing_city' => 'São Paulo', 'billing_cpf' => '123.456.789-00' )
);
$check( 'an address is saved with fields left empty', $written->get_status(), 200 );
$check( 'the postcode is formatted for the country', get_user_meta( $member, 'billing_postcode', true ), '01310-100' );
$check( 'the plugin field is stored as a meta of its own', get_user_meta( $member, 'billing_cpf', true ), '123.456.789-00' );
$check( 'and comes back in the form', $field( $written->get_data(), 'billing_cpf' )['value'], '123.456.789-00' );

$invalid = $call( 'POST', "{$base}/billing", array( 'billing_country' => 'BR', 'billing_state' => 'XX', 'billing_email' => 'not-an-email', 'billing_postcode' => 'abc' ) );
$check( 'what is filled in has to be valid', $invalid->get_status() . ':' . implode( ',', array_keys( $invalid->get_data()['data']['fields'] ) ), '422:billing_postcode,billing_state,billing_email' );
$check( 'and nothing of that request is stored', get_user_meta( $member, 'billing_state', true ), 'SP' );
$check( 'a country the store does not sell to is refused', $call( 'POST', "{$base}/billing", array( 'billing_country' => 'ZZ' ) )->get_status(), 422 );

wp_set_current_user( $member );
$check( 'a customer does not reach the route', $call( 'GET', $base )->get_status(), 403 );

wp_set_current_user( 0 );
$check( 'nor does a visitor', $call( 'GET', $base )->get_status(), 401 );

$wpdb->query( 'ROLLBACK' );
wp_cache_flush();

echo "Result: {$pass} passed, {$fail} failed\n";

if ( $fail ) {
	exit( 1 );
}
