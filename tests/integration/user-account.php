<?php
/**
 * Integration test of `users/{id}/password-reset`.
 *
 * Usage: wp eval-file wp-content/plugins/flexify-dashboard/tests/integration/user-account.php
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

$mails = array();

add_filter(
	'pre_wp_mail',
	function ( $short, $atts ) use ( &$mails ) {
		$mails[] = is_array( $atts['to'] ) ? implode( ',', $atts['to'] ) : $atts['to'];

		return true;
	},
	10,
	2
);

$wpdb->query( 'START TRANSACTION' );

$pass = 0;
$fail = 0;
$check = function ( $label, $actual, $expected ) use ( &$pass, &$fail ) {
	$ok = $actual === $expected;
	$ok ? $pass++ : $fail++;
	echo ( $ok ? '  PASS ' : '  FAIL ' ) . $label . ' => ' . ( is_scalar( $actual ) ? var_export( $actual, true ) : wp_json_encode( $actual ) ) . "\n";
};

$reset = function ( $user_id ) {
	return rest_do_request( new WP_REST_Request( 'POST', "/flexify-dashboard/v1/users/{$user_id}/password-reset" ) );
};

$reader = wp_insert_user( array( 'user_login' => 'fd_reset_reader', 'user_email' => 'reader@example.test', 'user_pass' => wp_generate_password(), 'role' => 'subscriber' ) );
$other = wp_insert_user( array( 'user_login' => 'fd_reset_other', 'user_email' => 'other@example.test', 'user_pass' => wp_generate_password(), 'role' => 'subscriber' ) );

$response = $reset( $reader );
$check( 'an administrator sends the link', $response->get_status() . ':' . implode( '|', $mails ), '200:reader@example.test' );
$check( 'and a reset key is waiting for the user', '' !== (string) get_userdata( $reader )->user_activation_key, true );
$check( 'an unknown user is not found', $reset( 999999 )->get_status(), 404 );

wp_set_current_user( $reader );
$check( 'a user sends the link to themself', $reset( $reader )->get_status(), 200 );
$check( 'but not to someone else', $reset( $other )->get_status(), 403 );

wp_set_current_user( 0 );
$check( 'a visitor is refused', $reset( $reader )->get_status(), 401 );

$wpdb->query( 'ROLLBACK' );
wp_cache_flush();

echo "Result: {$pass} passed, {$fail} failed\n";

if ( $fail ) {
	exit( 1 );
}
