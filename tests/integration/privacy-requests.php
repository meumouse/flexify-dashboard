<?php
/**
 * Integration test of the `privacy/requests` routes.
 *
 * Usage: wp eval-file wp-content/plugins/flexify-dashboard/tests/integration/privacy-requests.php
 * Runs inside a database transaction that is rolled back at the end; no e-mail leaves the site.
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

$mails = 0;

add_filter(
	'pre_wp_mail',
	function () use ( &$mails ) {
		++$mails;

		return true;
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

$call = function ( $method, $path, array $params = array() ) {
	$request = new WP_REST_Request( $method, '/flexify-dashboard/v1/privacy/requests/' . $path );

	foreach ( $params as $key => $value ) {
		$request->set_param( $key, $value );
	}

	return rest_do_request( $request );
};

$person = wp_insert_user( array( 'user_login' => 'fd_privacy_person', 'user_email' => 'person@example.test', 'user_pass' => wp_generate_password(), 'role' => 'subscriber' ) );

$response = $call( 'POST', 'export', array( 'identifier' => 'person@example.test', 'confirm' => true ) );
$export = $response->get_data();
$check( 'an export request is opened, waiting for the person', $response->get_status() . ':' . $export['status'] . ':' . $export['email'], '201:pending:person@example.test' );
$check( 'and the confirmation is mailed', $mails, 1 );
$check( 'it carries the nonce of the action that builds the file', (bool) wp_verify_nonce( $export['nonce'], 'wp-privacy-export-personal-data-' . $export['id'] ), true );

$check( 'a second open request for the same person is refused', $call( 'POST', 'export', array( 'identifier' => 'person@example.test' ) )->get_status(), 422 );

$response = $call( 'POST', 'erase', array( 'identifier' => 'fd_privacy_person', 'confirm' => false ) );
$erase = $response->get_data();
$check( 'a request by username, without confirmation, starts confirmed', $response->get_status() . ':' . $erase['status'] . ':' . $erase['email'], '201:confirmed:person@example.test' );
$check( 'and mails nothing', $mails, 1 );

$check( 'an unknown person is refused, about the field', (int) isset( $call( 'POST', 'export', array( 'identifier' => 'nobody-here' ) )->get_data()['data']['fields']['identifier'] ), 1 );

$list = $call( 'GET', 'export' );
$check( 'the list has the export request and not the erasure', wp_list_pluck( $list->get_data(), 'id' ), array( $export['id'] ) );
$check( 'with the total in the headers', (int) $list->get_headers()['X-WP-Total'], 1 );
$check( 'a status narrows it', count( $call( 'GET', 'export', array( 'status' => 'request-completed' ) )->get_data() ), 0 );

$check( 'a request is not found under the other kind', $call( 'POST', 'erase/' . $export['id'] . '/complete' )->get_status(), 404 );

$check( 'the confirmation is resent', $call( 'POST', 'export/' . $export['id'] . '/resend' )->get_status() . ':' . $mails, '200:2' );

$done = $call( 'POST', 'export/' . $export['id'] . '/complete' )->get_data();
$check( 'a request is marked as completed', $done['status'] . ':' . (int) ( '' !== $done['completed'] ), 'completed:1' );

$check( 'a request is deleted', $call( 'DELETE', 'erase/' . $erase['id'] )->get_status() . ':' . (int) (bool) get_post( $erase['id'] ), '200:0' );
$check( 'an unknown kind is refused', $call( 'GET', 'nope' )->get_status(), 400 );

wp_set_current_user( $person );
$check( 'a subscriber is refused', $call( 'GET', 'export' )->get_status(), 403 );

$wpdb->query( 'ROLLBACK' );
wp_cache_flush();

echo "Result: {$pass} passed, {$fail} failed\n";

if ( $fail ) {
	exit( 1 );
}
