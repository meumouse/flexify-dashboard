<?php
/**
 * Integration test of the `files` routes: listing, reading, what is refused, and writing a file
 * back with the content it already had (so nothing on disk changes).
 *
 * Usage: wp eval-file wp-content/plugins/flexify-dashboard/tests/integration/file-editor.php
 */

defined( 'ABSPATH' ) || exit;

wp_set_current_user( 1 );

$pass = 0;
$fail = 0;
$check = function ( $label, $actual, $expected ) use ( &$pass, &$fail ) {
	$ok = $actual === $expected;
	$ok ? $pass++ : $fail++;
	echo ( $ok ? '  PASS ' : '  FAIL ' ) . $label . ' => ' . ( is_scalar( $actual ) ? var_export( $actual, true ) : wp_json_encode( $actual ) ) . "\n";
};

$call = function ( $method, $type, array $params = array() ) {
	$request = new WP_REST_Request( $method, '/flexify-dashboard/v1/files/' . $type );

	foreach ( $params as $key => $value ) {
		$request->set_param( $key, $value );
	}

	return rest_do_request( $request );
};

if ( ! current_user_can( 'edit_themes' ) ) {
	echo "  SKIP file editing is turned off on this site (DISALLOW_FILE_EDIT)\n";
	$check( 'and the route refuses, as the native editor does', $call( 'GET', 'theme', array( 'target' => get_stylesheet() ) )->get_status(), 403 );
	echo "Result: {$pass} passed, {$fail} failed\n";
	exit( $fail ? 1 : 0 );
}

$theme = get_stylesheet();
$response = $call( 'GET', 'theme', array( 'target' => $theme ) );
$files = $response->get_data()['files'] ?? array();

$check( 'the files of a theme are listed', $response->get_status() . ':' . (int) in_array( 'style.css', $files, true ), '200:1' );
$check( 'without the content of any', isset( $response->get_data()['content'] ), false );

$response = $call( 'GET', 'theme', array( 'target' => $theme, 'file' => 'style.css' ) );
$style = $response->get_data();
$check( 'a file is read', $response->get_status() . ':' . (int) str_contains( (string) $style['content'], 'Theme Name' ), '200:1' );

foreach ( array( '../../../wp-config.php', '..\..\..\wp-config.php', '/etc/passwd', 'style.css/../../../../wp-config.php' ) as $escape ) {
	$check( "a path out of the theme is not a file of it ({$escape})", $call( 'GET', 'theme', array( 'target' => $theme, 'file' => $escape ) )->get_status(), 404 );
	$check( 'nor can it be written', $call( 'POST', 'theme', array( 'target' => $theme, 'file' => $escape, 'content' => 'x' ) )->get_status(), 404 );
}

$check( 'an unknown theme is not found', $call( 'GET', 'theme', array( 'target' => 'fd-no-such-theme' ) )->get_status(), 404 );
$check( 'a theme name cannot climb out either', $call( 'GET', 'theme', array( 'target' => '../plugins' ) )->get_status(), 404 );

$plugin = 'flexify-dashboard/flexify-dashboard.php';
$response = $call( 'GET', 'plugin', array( 'target' => $plugin ) );
$check( 'the files of a plugin are listed, by their path under the plugins folder', $response->get_status() . ':' . (int) in_array( $plugin, $response->get_data()['files'], true ), '200:1' );
$check( 'a file of another plugin is not a file of this one', $call( 'GET', 'plugin', array( 'target' => $plugin, 'file' => 'woocommerce/woocommerce.php' ) )->get_status(), 404 );
$check( 'an unknown kind is refused', $call( 'GET', 'nope', array( 'target' => $theme ) )->get_status(), 400 );

// The same content back: the write path runs, the file stays as it was.
$before = md5_file( get_stylesheet_directory() . '/style.css' );
$response = $call( 'POST', 'theme', array( 'target' => $theme, 'file' => 'style.css', 'content' => $style['content'] ) );
$check( 'a file is written', $response->get_status(), 200 );
$check( 'and is what it was', md5_file( get_stylesheet_directory() . '/style.css' ), $before );

$editor = get_user_by( 'login', 'fd_files_test' );
$editor_id = $editor ? $editor->ID : wp_insert_user( array( 'user_login' => 'fd_files_test', 'user_pass' => wp_generate_password(), 'role' => 'editor' ) );
wp_set_current_user( $editor_id );
$check( 'an editor is refused', $call( 'GET', 'theme', array( 'target' => $theme ) )->get_status(), 403 );

require_once ABSPATH . 'wp-admin/includes/user.php';
wp_delete_user( $editor_id );

wp_set_current_user( 0 );
$check( 'a visitor is refused', $call( 'GET', 'theme', array( 'target' => $theme ) )->get_status(), 401 );

echo "Result: {$pass} passed, {$fail} failed\n";

if ( $fail ) {
	exit( 1 );
}
