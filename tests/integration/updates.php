<?php
/**
 * Integration test of the `updates` routes: the list and what is refused. Nothing is updated.
 *
 * Usage: wp eval-file wp-content/plugins/flexify-dashboard/tests/integration/updates.php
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

$call = function ( $method, $path, array $params = array() ) {
	$request = new WP_REST_Request( $method, '/flexify-dashboard/v1/' . $path );

	foreach ( $params as $key => $value ) {
		$request->set_param( $key, $value );
	}

	return rest_do_request( $request );
};

// A plugin and a theme "with an update", planted in the transients WordPress reads them from.
require_once ABSPATH . 'wp-admin/includes/plugin.php';

$plugin_file = 'flexify-dashboard/flexify-dashboard.php';
$plugins = get_site_transient( 'update_plugins' );
$plugins = is_object( $plugins ) ? $plugins : new stdClass();
$plugins->response = array( $plugin_file => (object) array( 'slug' => 'flexify-dashboard', 'plugin' => $plugin_file, 'new_version' => '99.0.0', 'package' => '' ) );
set_site_transient( 'update_plugins', $plugins );

$stylesheet = get_stylesheet();
$themes = get_site_transient( 'update_themes' );
$themes = is_object( $themes ) ? $themes : new stdClass();
$themes->response = array( $stylesheet => array( 'theme' => $stylesheet, 'new_version' => '99.0', 'package' => 'https://example.test/theme.zip' ) );
set_site_transient( 'update_themes', $themes );

$response = $call( 'GET', 'updates' );
$data = $response->get_data();

$check( 'the list answers', $response->get_status(), 200 );
$check( 'WordPress says its version', $data['core']['current'], wp_get_wp_version() );
$check( 'a plugin with an update is listed by the slug its route takes', wp_list_pluck( $data['plugins'], 'new_version', 'slug' ), array( 'flexify-dashboard' => '99.0.0' ) );
$check( 'and one WordPress cannot download is marked', $data['plugins'][0]['has_package'], false );
$check( 'a theme with an update is listed', $data['themes'][0]['stylesheet'] . ':' . $data['themes'][0]['new_version'] . ':' . (int) $data['themes'][0]['has_package'], $stylesheet . ':99.0:1' );

$data = $call( 'POST', 'updates/core/auto', array( 'major' => true ) )->get_data();
$check( 'automatic major updates are turned on', (int) $data['core']['auto_major'] . ':' . get_site_option( 'auto_update_core_major' ), '1:enabled' );
$data = $call( 'POST', 'updates/core/auto', array( 'major' => false ) )->get_data();
$check( 'and off', (int) $data['core']['auto_major'] . ':' . get_site_option( 'auto_update_core_major' ), '0:disabled' );

$editor = wp_insert_user( array( 'user_login' => 'fd_updates_test', 'user_pass' => wp_generate_password(), 'role' => 'editor' ) );
wp_set_current_user( $editor );
$check( 'an editor is refused the list', $call( 'GET', 'updates' )->get_status(), 403 );
$check( 'and the update of WordPress', $call( 'POST', 'updates/core' )->get_status(), 403 );

wp_set_current_user( 0 );
$check( 'a visitor is refused', $call( 'GET', 'updates' )->get_status(), 401 );

$wpdb->query( 'ROLLBACK' );
wp_cache_flush();

echo "Result: {$pass} passed, {$fail} failed\n";

if ( $fail ) {
	exit( 1 );
}
