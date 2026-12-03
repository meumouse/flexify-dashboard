<?php
/**
 * Integration test of the `themes` routes: the list, activating, automatic updates, and what is
 * refused. Nothing is installed or updated for real, and the only theme deleted is one the test
 * writes for that.
 *
 * Usage: wp eval-file wp-content/plugins/flexify-dashboard/tests/integration/themes.php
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

$by = function ( $response ) {
	return array_column( $response->get_data()['themes'], null, 'stylesheet' );
};

$original = get_stylesheet();
$response = $call( 'GET', 'themes' );
$themes = $by( $response );

$check( 'the list answers', $response->get_status(), 200 );
$check( 'every installed theme is in it', count( $themes ), count( wp_get_themes( array( 'errors' => null ) ) ) );
$check( 'the active theme comes first and is marked', $response->get_data()['themes'][0]['stylesheet'] . ':' . (int) $themes[ $original ]['active'], $original . ':1' );

$other = null;

foreach ( $themes as $stylesheet => $theme ) {
	if ( ! $theme['in_use'] && '' === $theme['error'] ) {
		$other = $stylesheet;
		break;
	}
}

if ( $other ) {
	$check( 'a theme in use cannot be deleted', $call( 'DELETE', 'themes/' . $original )->get_status(), 409 );

	$themes = $by( $call( 'POST', "themes/{$other}/activate" ) );
	$check( 'another theme is activated', get_stylesheet() . ':' . (int) $themes[ $other ]['active'] . ':' . (int) $themes[ $original ]['active'], $other . ':1:0' );

	$themes = $by( $call( 'POST', "themes/{$other}/auto-update", array( 'enabled' => true ) ) );
	$check( 'automatic updates are turned on', (int) $themes[ $other ]['auto_update'] . ':' . (int) in_array( $other, (array) get_site_option( 'auto_update_themes' ), true ), '1:1' );

	$themes = $by( $call( 'POST', "themes/{$other}/auto-update", array( 'enabled' => false ) ) );
	$check( 'and off again', (int) $themes[ $other ]['auto_update'], 0 );

	switch_theme( $original );
} else {
	echo "  SKIP only one usable theme is installed\n";
}

// A theme written for this, so a real one is not lost: a folder with the two files that make a theme.
$fixture = get_theme_root() . '/fd-test-delete';
wp_mkdir_p( $fixture );
file_put_contents( $fixture . '/style.css', "/*
Theme Name: FD Test Delete
*/
" );
file_put_contents( $fixture . '/index.php', "<?php
" );
wp_clean_themes_cache();

$check( 'the theme to delete is listed', isset( $by( $call( 'GET', 'themes' ) )['fd-test-delete'] ), true );
$response = $call( 'DELETE', 'themes/fd-test-delete' );
$check( 'a theme not in use is deleted', $response->get_status() . ':' . (int) is_dir( $fixture ), '200:0' );
$check( 'and the answer no longer lists it', 200 === $response->get_status() && isset( $by( $response )['fd-test-delete'] ), false );

$check( 'an unknown theme is not found', $call( 'POST', 'themes/fd-no-such-theme/activate' )->get_status(), 404 );

// `WP_Theme::exists()` is true for any folder that exists: `..` would be wp-content itself.
foreach ( array( '..', '.' ) as $folder ) {
	$check( "a folder that is not a theme is not one ({$folder}): activate", $call( 'POST', "themes/{$folder}/activate" )->get_status(), 404 );
	$check( "a folder that is not a theme is not one ({$folder}): delete", $call( 'DELETE', "themes/{$folder}" )->get_status(), 404 );
}
$check( 'and wp-content is still there', is_dir( WP_CONTENT_DIR . '/plugins' ), true );
$check( 'an upload without a file is refused', $call( 'POST', 'themes/install' )->get_status(), 400 );
$check( 'a theme already installed is not installed again', $call( 'POST', "themes/repository/{$original}/install" )->get_status(), 409 );

$editor = wp_insert_user( array( 'user_login' => 'fd_themes_test', 'user_pass' => wp_generate_password(), 'role' => 'editor' ) );
wp_set_current_user( $editor );
$check( 'an editor is refused', $call( 'GET', 'themes' )->get_status(), 403 );

wp_set_current_user( 0 );
$check( 'a visitor is refused', $call( 'GET', 'themes' )->get_status(), 401 );

$wpdb->query( 'ROLLBACK' );
wp_cache_flush();

echo "Result: {$pass} passed, {$fail} failed\n";

if ( $fail ) {
	exit( 1 );
}
