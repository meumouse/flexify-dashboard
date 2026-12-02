<?php
/**
 * Integration test of restoring a post revision (`posts/{id}/revisions/{revision}/restore`).
 *
 * Usage: wp eval-file wp-content/plugins/flexify-dashboard/tests/integration/revisions.php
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

$restore = function ( $post_id, $revision_id ) {
	return rest_do_request( new WP_REST_Request( 'POST', "/flexify-dashboard/v1/posts/{$post_id}/revisions/{$revision_id}/restore" ) );
};

$post_id = wp_insert_post( array( 'post_title' => 'FD revision test', 'post_content' => 'First version', 'post_status' => 'publish' ) );
wp_update_post( array( 'ID' => $post_id, 'post_content' => 'Second version' ) );
wp_update_post( array( 'ID' => $post_id, 'post_content' => 'Third version' ) );

$revisions = array_values( wp_get_post_revisions( $post_id, array( 'order' => 'ASC' ) ) );
$first = null;

foreach ( $revisions as $revision ) {
	if ( 'Second version' === $revision->post_content ) {
		$first = $revision;
	}
}

// WordPress keeps a revision of what a save wrote, not of what was there before the first one.
$check( 'the post kept the version of its first update', (bool) $first, true );

if ( $first ) {
	$response = $restore( $post_id, $first->ID );
	$check( 'the revision is restored', $response->get_status() . ':' . get_post( $post_id )->post_content, '200:Second version' );
	$check( 'and what was there became a revision', in_array( 'Third version', wp_list_pluck( wp_get_post_revisions( $post_id ), 'post_content' ), true ), true );

	$other = wp_insert_post( array( 'post_title' => 'FD other post', 'post_content' => 'Untouched', 'post_status' => 'publish' ) );
	$check( 'a revision of another post is refused', $restore( $other, $first->ID )->get_status() . ':' . get_post( $other )->post_content, '404:Untouched' );

	$subscriber = wp_insert_user( array( 'user_login' => 'fd_revisions_test', 'user_pass' => wp_generate_password(), 'role' => 'subscriber' ) );
	wp_set_current_user( $subscriber );
	$check( 'a subscriber is refused', $restore( $post_id, $first->ID )->get_status(), 403 );

	wp_set_current_user( 0 );
	$check( 'a visitor is refused', $restore( $post_id, $first->ID )->get_status(), 401 );
}

$wpdb->query( 'ROLLBACK' );
wp_cache_flush();

echo "Result: {$pass} passed, {$fail} failed\n";

if ( $fail ) {
	exit( 1 );
}
