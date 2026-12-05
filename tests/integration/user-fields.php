<?php
/**
 * Integration test of the profile fields: `user-fields` and `users/{id}/fields`.
 *
 * Usage: wp eval-file wp-content/plugins/flexify-dashboard/tests/integration/user-fields.php
 * Runs inside a database transaction that is rolled back at the end.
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

$wpdb->query( 'START TRANSACTION' );

$pass = 0;
$fail = 0;
$check = function ( $label, $actual, $expected ) use ( &$pass, &$fail ) {
	$ok = $actual === $expected;
	$ok ? $pass++ : $fail++;
	echo ( $ok ? '  PASS ' : '  FAIL ' ) . $label . ' => ' . ( is_scalar( $actual ) ? var_export( $actual, true ) : wp_json_encode( $actual ) ) . "\n";
};

$call = function ( $method, $route, $body = null ) {
	$request = new WP_REST_Request( $method, '/flexify-dashboard/v1/' . $route );

	if ( null !== $body ) {
		$request->set_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $body ) );
	}

	return rest_do_request( $request );
};

$value_of = function ( $response, $key ) {
	foreach ( $response->get_data()['fields'] as $field ) {
		if ( $field['key'] === $key ) {
			return $field['value'];
		}
	}

	return null;
};

$member = wp_insert_user( array( 'user_login' => 'fd_fields_member', 'user_email' => 'fields-member@example.test', 'user_pass' => wp_generate_password(), 'role' => 'subscriber' ) );
$other = wp_insert_user( array( 'user_login' => 'fd_fields_other', 'user_email' => 'fields-other@example.test', 'user_pass' => wp_generate_password(), 'role' => 'subscriber' ) );

$fields = array(
	array( 'key' => 'Fd Test CPF!', 'label' => 'CPF', 'type' => 'text', 'required' => true, 'customer' => true ),
	array( 'key' => 'fd_test_birth', 'label' => 'Birth date', 'type' => 'date', 'customer' => true ),
	array( 'key' => 'fd_test_tier', 'label' => 'Tier', 'type' => 'select', 'options' => array( array( 'value' => 'gold', 'label' => 'Gold' ), 'Silver' ) ),
	array( 'key' => 'fd_test_vip', 'label' => 'VIP', 'type' => 'toggle' ),
);

$saved = $call( 'PUT', 'user-fields', array( 'fields' => $fields ) );
$check( 'an administrator stores the fields', $saved->get_status(), 200 );
$check( 'keys are cleaned and the order is kept', wp_list_pluck( $saved->get_data()['fields'], 'key' ), array( 'fdtestcpf', 'fd_test_birth', 'fd_test_tier', 'fd_test_vip' ) );
$check( 'an option given as text is its own value', $saved->get_data()['fields'][2]['options'][1], array( 'value' => 'Silver', 'label' => 'Silver' ) );

$bad = $call( 'PUT', 'user-fields', array( 'fields' => array( array( 'key' => $wpdb->prefix . 'capabilities', 'label' => 'Roles' ), array( 'key' => 'first_name', 'label' => 'Name' ), array( 'key' => 'fd_x', 'label' => '' ), array( 'key' => 'fd_list', 'label' => 'List', 'type' => 'select' ) ) ) );
$check( 'core meta, an empty label and an empty list are refused', $bad->get_status() . ':' . implode( ',', array_keys( $bad->get_data()['data']['fields'] ) ), '422:0,1,2,3' );
$check( 'and what was stored stays', count( $call( 'GET', 'user-fields' )->get_data()['fields'] ), 4 );

$written = $call( 'POST', "users/{$member}/fields", array( 'fdtestcpf' => ' 123.456.789-00 ', 'fd_test_birth' => '1990-02-28', 'fd_test_tier' => 'gold', 'fd_test_vip' => true, 'fd_unknown' => 'x' ) );
$check( 'an administrator fills in a user', $written->get_status(), 200 );
$check( 'text is trimmed', get_user_meta( $member, 'fdtestcpf', true ), '123.456.789-00' );
$check( 'a toggle answers as a boolean', $value_of( $written, 'fd_test_vip' ), true );
$check( 'an unknown key writes nothing', get_user_meta( $member, 'fd_unknown', true ), '' );

$invalid = $call( 'POST', "users/{$member}/fields", array( 'fdtestcpf' => '', 'fd_test_birth' => '1990-02-31', 'fd_test_tier' => 'bronze' ) );
$check( 'a required field, a date and a list are validated', $invalid->get_status() . ':' . implode( ',', array_keys( $invalid->get_data()['data']['fields'] ) ), '422:fdtestcpf,fd_test_birth,fd_test_tier' );
$check( 'and nothing of that request is stored', get_user_meta( $member, 'fd_test_birth', true ), '1990-02-28' );

$call( 'POST', "users/{$member}/fields", array( 'fd_test_vip' => false ) );
$check( 'an emptied value leaves no meta behind', metadata_exists( 'user', $member, 'fd_test_vip' ), false );

$completion = $call( 'GET', "users/{$member}/fields" )->get_data()['completion'];
$check( 'a profile with no name and no phone is not complete', $completion['percent'] < 100 && false === $completion['checks'][0]['done'], true );

wp_update_user( array( 'ID' => $member, 'first_name' => 'Fields', 'last_name' => 'Member' ) );
update_user_meta( $member, 'billing_phone', '11999990000' );
$completion = $call( 'GET', "users/{$member}/fields" )->get_data()['completion'];
$check( 'name and phone count once filled in', array( $completion['checks'][0]['done'], $completion['checks'][1]['done'] ), array( true, true ) );

wp_set_current_user( $member );
$own = $call( 'GET', "users/{$member}/fields" );
$check( 'a user sees only the fields meant for them', wp_list_pluck( $own->get_data()['fields'], 'key' ), array( 'fdtestcpf', 'fd_test_birth' ) );
$call( 'POST', "users/{$member}/fields", array( 'fd_test_tier' => 'Silver', 'fd_test_birth' => '1991-03-01' ) );
$check( 'and cannot write the ones the staff keeps', get_user_meta( $member, 'fd_test_tier', true ) . '|' . get_user_meta( $member, 'fd_test_birth', true ), 'gold|1991-03-01' );
$check( 'nor read someone else', $call( 'GET', "users/{$other}/fields" )->get_status(), 403 );
$check( 'nor change which fields there are', $call( 'PUT', 'user-fields', array( 'fields' => array() ) )->get_status(), 403 );

wp_set_current_user( 0 );
$check( 'a visitor is refused', $call( 'GET', "users/{$member}/fields" )->get_status(), 401 );

$wpdb->query( 'ROLLBACK' );
wp_cache_flush();

echo "Result: {$pass} passed, {$fail} failed\n";

if ( $fail ) {
	exit( 1 );
}
