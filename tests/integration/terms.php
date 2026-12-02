<?php
/**
 * Integration test of the `terms/{taxonomy}` route, for taxonomies without a REST route of their own.
 *
 * Usage: wp eval-file wp-content/plugins/flexify-dashboard/tests/integration/terms.php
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

register_taxonomy( 'fd_test_flat', 'post', array( 'show_ui' => true, 'show_in_rest' => false ) );
register_taxonomy( 'fd_test_tree', 'post', array( 'show_ui' => true, 'show_in_rest' => false, 'hierarchical' => true ) );
register_taxonomy( 'fd_test_hidden', 'post', array( 'show_ui' => false ) );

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

$response = $call( 'POST', 'terms/fd_test_flat', array( 'name' => 'Rock', 'description' => 'Loud <script>x</script>' ) );
$rock = $response->get_data();
$check( 'a term is created', $response->get_status() . ':' . $rock['name'] . ':' . $rock['slug'], '201:Rock:rock' );
$check( 'its description is cleaned', $rock['description'], 'Loud x' );

$response = $call( 'POST', 'terms/fd_test_flat', array( 'name' => 'Rock' ) );
$check( 'a second term with the name is refused, about the name', $response->get_status() . ':' . (int) isset( $response->get_data()['data']['fields']['name'] ), '422:1' );

$check( 'a term needs a name', $call( 'POST', 'terms/fd_test_flat', array( 'name' => '  ' ) )->get_status(), 422 );

$call( 'POST', 'terms/fd_test_flat', array( 'name' => 'Jazz' ) );
$response = $call( 'GET', 'terms/fd_test_flat', array( 'per_page' => 1, 'orderby' => 'name' ) );
$check( 'the list is paged, with the totals in the headers', count( $response->get_data() ) . ':' . $response->get_headers()['X-WP-Total'] . ':' . $response->get_headers()['X-WP-TotalPages'], '1:2:2' );
$check( 'in the order asked', $response->get_data()[0]['name'], 'Jazz' );
$check( 'a search narrows it', wp_list_pluck( $call( 'GET', 'terms/fd_test_flat', array( 'search' => 'roc' ) )->get_data(), 'name' ), array( 'Rock' ) );

$response = $call( 'POST', 'terms/fd_test_flat/' . $rock['id'], array( 'name' => 'Hard rock', 'slug' => 'hard-rock' ) );
$check( 'a term is renamed', $response->get_data()['name'] . ':' . $response->get_data()['slug'], 'Hard rock:hard-rock' );

$response = $call( 'POST', 'terms/fd_test_flat/' . $rock['id'], array( 'parent' => 999 ) );
$check( 'a parent is ignored in a taxonomy without levels', $response->get_data()['parent'], 0 );

$books = $call( 'POST', 'terms/fd_test_tree', array( 'name' => 'Books' ) )->get_data();
$fiction = $call( 'POST', 'terms/fd_test_tree', array( 'name' => 'Fiction', 'parent' => $books['id'] ) )->get_data();
$check( 'and kept in one with levels', $fiction['parent'], $books['id'] );

$response = $call( 'DELETE', 'terms/fd_test_flat/' . $rock['id'] );
$check( 'a term is deleted', $response->get_status() . ':' . (int) $response->get_data()['deleted'] . ':' . (int) term_exists( $rock['id'], 'fd_test_flat' ), '200:1:0' );
$check( 'a term of another taxonomy is not found here', $call( 'GET', 'terms/fd_test_flat/' . $books['id'] )->get_status(), 404 );

$check( 'a taxonomy without a screen is refused', $call( 'GET', 'terms/fd_test_hidden' )->get_status(), 404 );
$check( 'an unknown taxonomy is refused', $call( 'GET', 'terms/nope' )->get_status(), 404 );
$check( 'a sort the route does not know is refused', $call( 'GET', 'terms/fd_test_flat', array( 'orderby' => 'term_group' ) )->get_status(), 400 );

wp_set_current_user( 0 );
$check( 'a visitor is refused', $call( 'GET', 'terms/fd_test_flat' )->get_status(), 401 );

$subscriber = wp_insert_user( array( 'user_login' => 'fd_terms_test', 'user_pass' => wp_generate_password(), 'role' => 'subscriber' ) );
wp_set_current_user( $subscriber );
$check( 'a subscriber is refused', $call( 'POST', 'terms/fd_test_flat', array( 'name' => 'Pop' ) )->get_status(), 403 );

$wpdb->query( 'ROLLBACK' );
wp_cache_flush();

echo "Result: {$pass} passed, {$fail} failed\n";

if ( $fail ) {
	exit( 1 );
}
