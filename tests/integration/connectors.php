<?php
/**
 * Integration test of the `connectors` route.
 *
 * Usage: wp eval-file wp-content/plugins/flexify-dashboard/tests/integration/connectors.php
 * Registers three connectors in this process only and stores their credentials inside a database
 * transaction that is rolled back at the end. Calls no external service.
 */

defined( 'ABSPATH' ) || exit;

if ( ! MeuMouse\Flexify_Dashboard\Rest\Connectors::is_available() ) {
	echo "SKIP this WordPress has no connectors (7.0 and later).\n";

	return;
}

global $wpdb;
wp_set_current_user( 1 );

$pass = 0;
$fail = 0;
$check = function ( $label, $actual, $expected ) use ( &$pass, &$fail ) {
	$ok = $actual === $expected;
	$ok ? $pass++ : $fail++;
	echo ( $ok ? '  PASS ' : '  FAIL ' ) . $label . ' => ' . ( is_scalar( $actual ) ? var_export( $actual, true ) : wp_json_encode( $actual ) ) . "\n";
};

$read = function () {
	return rest_do_request( new WP_REST_Request( 'GET', '/flexify-dashboard/v1/connectors' ) );
};

$find = function ( array $data, $id ) {
	foreach ( $data['connectors'] as $connector ) {
		if ( $connector['id'] === $id ) {
			return $connector;
		}
	}

	return null;
};

define( 'FD_TEST_FIXED_KEY', 'fixed-secret-7777' );

$registry = WP_Connector_Registry::get_instance();

$registry->register(
	'fd-test-key',
	array(
		'name'           => 'Test <b>Key</b>',
		'description'    => 'With an API key.',
		'type'           => 'test_service',
		'authentication' => array( 'method' => 'api_key', 'setting_name' => 'fd_test_key_api_key', 'credentials_url' => 'https://example.com/keys' ),
	)
);
$registry->register(
	'fd-test-site',
	array(
		'name'           => 'Test Site',
		'type'           => 'test_service',
		'authentication' => array( 'method' => 'application_password', 'setting_name' => 'fd_test_site_credentials' ),
	)
);
$registry->register(
	'fd-test-fixed',
	array(
		'name'           => 'Test Fixed',
		'type'           => 'test_service',
		'authentication' => array( 'method' => 'api_key', 'setting_name' => 'fd_test_fixed_api_key', 'constant_name' => 'FD_TEST_FIXED_KEY' ),
	)
);
$registry->register(
	'fd-test-plugin',
	array(
		'name'           => 'Test Plugin',
		'type'           => 'test_service',
		'authentication' => array( 'method' => 'none' ),
		'plugin'         => array( 'file' => 'fd-not-installed/main.php', 'is_active' => '__return_false' ),
	)
);

$wpdb->query( 'START TRANSACTION' );

$response = $read();
$data = $response->get_data();

$check( 'an administrator reads the connectors', $response->get_status(), 200 );
$check( 'the answer says what the user may do', array_keys( $data['can'] ), array( 'install', 'activate' ) );

$key = $find( $data, 'fd-test-key' );
$check( 'a connector without credentials is not connected', array( $key['method'], $key['setting'], $key['source'], $key['connected'], $key['hint'] ), array( 'api_key', 'fd_test_key_api_key', 'none', false, '' ) );
$check( 'its name is text, not markup', $key['name'], 'Test Key' );
$check( 'and it has no plugin to install', $key['plugin'], null );

$plugin = $find( $data, 'fd-test-plugin' );
$check( 'a plugin that is not on the site is said so, with its directory slug', $plugin['plugin'], array( 'file' => 'fd-not-installed/main.php', 'slug' => 'fd-not-installed', 'installed' => false, 'active' => false ) );
$check( 'a connector without authentication names no setting', array( $plugin['method'], $plugin['setting'] ), array( 'none', '' ) );

if ( ! file_exists( WP_PLUGIN_DIR . '/akismet/akismet.php' ) ) {
	$check( 'Akismet is not listed while it is not installed', $find( $data, 'akismet' ), null );
}

update_option( 'fd_test_key_api_key', 'sk-secret-abcdef1234' );
update_option( 'fd_test_site_credentials', array( 'username' => 'maria', 'password' => 'abcd efgh ijkl' ) );
update_option( 'fd_test_fixed_api_key', 'stored-but-ignored-9999' );

$data = $read()->get_data();
$json = wp_json_encode( $data );
$key = $find( $data, 'fd-test-key' );
$site = $find( $data, 'fd-test-site' );
$fixed = $find( $data, 'fd-test-fixed' );

$check( 'a stored key connects, and is told apart by its last four characters', array( $key['source'], $key['connected'], substr( $key['hint'], -4 ) ), array( 'database', true, '1234' ) );
$check( 'an application password is told apart by its user name', array( $site['source'], $site['connected'], $site['hint'] ), array( 'database', true, 'maria' ) );
$check( 'a key set in a constant wins over the database, with nothing to tell it by', array( $fixed['source'], $fixed['connected'], $fixed['hint'] ), array( 'constant', true, '' ) );
$check( 'no secret is in the answer', (bool) preg_match( '/sk-secret|abcdef|abcd efgh|fixed-secret|stored-but-ignored/', $json ), false );

update_option( 'fd_test_key_api_key', 'short' );
$check( 'a key too short to show a part of shows none', $find( $read()->get_data(), 'fd-test-key' )['hint'], '' );

$reader = wp_insert_user( array( 'user_login' => 'fd_connectors_reader', 'user_email' => 'connectors-reader@example.test', 'user_pass' => wp_generate_password(), 'role' => 'editor' ) );
wp_set_current_user( $reader );
$check( 'an editor is refused', $read()->get_status(), 403 );

wp_set_current_user( 0 );
$check( 'a visitor is refused', $read()->get_status(), 401 );

$wpdb->query( 'ROLLBACK' );
wp_cache_flush();

foreach ( array( 'fd-test-key', 'fd-test-site', 'fd-test-fixed', 'fd-test-plugin' ) as $id ) {
	$registry->unregister( $id );
}

echo "Result: {$pass} passed, {$fail} failed\n";

if ( $fail ) {
	exit( 1 );
}
