<?php
/**
 * Integration test of the WordPress settings screens (`SiteSettingsSchema` and its REST route).
 *
 * Usage: wp eval-file wp-content/plugins/flexify-dashboard/tests/integration/site-settings.php
 * Runs inside a database transaction that is rolled back at the end.
 */

defined( 'ABSPATH' ) || exit;

use MeuMouse\Flexify_Dashboard\Options\SiteSettingsSchema;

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

// No confirmation e-mail leaves the test.
add_filter( 'pre_wp_mail', '__return_true' );

$wpdb->query( 'START TRANSACTION' );

$pass = 0;
$fail = 0;
$check = function ( $label, $actual, $expected ) use ( &$pass, &$fail ) {
	$ok = is_callable( $expected ) ? $expected( $actual ) : $actual === $expected;
	$ok ? $pass++ : $fail++;
	echo ( $ok ? '  PASS ' : '  FAIL ' ) . $label . ' => ' . ( is_scalar( $actual ) ? var_export( $actual, true ) : wp_json_encode( $actual ) ) . "\n";
};

/*
 * 1. The schema against core's own list of the options each screen saves (wp-admin/options.php).
 *    Core adding or dropping an option of a screen must fail here.
 */
$source = (string) file_get_contents( ABSPATH . 'wp-admin/options.php' );
$allowed = array();

if ( preg_match( '/\$allowed_options\s*=\s*array\((.*?)\n\);/s', $source, $block ) ) {
	preg_match_all( "/'(\w+)'\s*=>\s*array\((.*?)\),/s", $block[1], $pages, PREG_SET_ORDER );

	foreach ( $pages as $page ) {
		preg_match_all( "/'(\w+)'/", $page[2], $names );
		$allowed[ $page[1] ] = $names[1];
	}
}

preg_match_all( "/\\\$allowed_options\['(\w+)'\]\[\]\s*=\s*'(\w+)'/", $source, $extra, PREG_SET_ORDER );

foreach ( $extra as $match ) {
	$allowed[ $match[1] ][] = $match[2];
}

$check( 'core list of allowed options was read', count( $allowed ) >= 5, true );

// Options of a screen the form leaves out on purpose.
$left_out = array(
	'general' => array( 'gmt_offset' ), // Stored through the time zone field.
	'writing' => array( 'default_link_category', 'use_smilies', 'use_balanceTags' ), // The link manager, and options core no longer shows.
	'reading' => array( 'blog_charset' ), // Core no longer shows it.
	'media'   => array( 'image_default_size', 'image_default_align', 'image_default_link_type', 'upload_path', 'upload_url_path' ), // Not on the screen, or only on sites that moved the uploads folder.
);

// Options the form only shows on some sites (theme support, a filter, another option).
$sometimes = array( 'default_post_format', 'ping_sites', 'show_on_front', 'page_on_front', 'page_for_posts' );

foreach ( array_keys( SiteSettingsSchema::SCREENS ) as $screen ) {
	$ids = array();

	foreach ( SiteSettingsSchema::get_schema( $screen )['groups'] as $group ) {
		foreach ( $group['fields'] as $field ) {
			if ( 'info' !== $field['type'] ) {
				$ids[] = $field['id'];
			}
		}
	}

	$core = $allowed[ $screen ] ?? array();

	// Permalinks and privacy are not saved by options.php: nothing of core to compare with.
	if ( ! $core ) {
		$check( "{$screen}: has fields", count( $ids ) > 0, true );
		continue;
	}

	$check( "{$screen}: every field is an option core saves on that screen", array_values( array_diff( $ids, $core ) ), array() );
	$check( "{$screen}: no option of core is missing", array_values( array_diff( $core, $ids, $left_out[ $screen ] ?? array(), $sometimes ) ), array() );
}

/*
 * 2. Saving.
 */
$result = SiteSettingsSchema::save( 'general', array( 'blogname' => '  FD test site  ', 'not_an_option' => 'x', 'siteurl_like' => 'y' ) );
$check( 'a plain option is stored, sanitized', get_option( 'blogname' ), 'FD test site' );
$check( 'a key outside the schema is ignored', get_option( 'not_an_option', 'absent' ), 'absent' );
$check( 'no errors for a valid save', $result['errors'], array() );

SiteSettingsSchema::save( 'general', array( 'timezone_string' => 'UTC-3' ) );
$check( 'a manual offset goes to gmt_offset', (float) get_option( 'gmt_offset' ), -3.0 );
$check( 'and clears the city', get_option( 'timezone_string' ), '' );

SiteSettingsSchema::save( 'general', array( 'timezone_string' => 'America/Sao_Paulo' ) );
$check( 'a city is stored as the time zone', get_option( 'timezone_string' ), 'America/Sao_Paulo' );

$result = SiteSettingsSchema::save( 'general', array( 'timezone_string' => 'Mars/Olympus' ) );
$check( 'an unknown time zone is refused', isset( $result['errors']['timezone_string'] ), true );
$check( 'and the stored one is kept', get_option( 'timezone_string' ), 'America/Sao_Paulo' );

$admin_email = get_option( 'admin_email' );
$result = SiteSettingsSchema::save( 'general', array( 'new_admin_email' => 'not-an-email' ) );
$check( 'an invalid e-mail is refused', isset( $result['errors']['new_admin_email'] ), true );

SiteSettingsSchema::save( 'general', array( 'new_admin_email' => 'new-admin@example.test' ) );
$check( 'a new e-mail waits for confirmation', get_option( 'new_admin_email' ), 'new-admin@example.test' );
$check( 'and the current one is still in place', get_option( 'admin_email' ), $admin_email );

SiteSettingsSchema::save( 'general', array( 'new_admin_email' => $admin_email ) );
$check( 'typing the current e-mail cancels the request', get_option( 'new_admin_email', 'absent' ), 'absent' );

SiteSettingsSchema::save( 'reading', array( 'blog_public' => true, 'posts_per_page' => '7' ) );
$check( 'discouraging search engines stores blog_public 0', (string) get_option( 'blog_public' ), '0' );
$check( 'a number is stored as a number', (int) get_option( 'posts_per_page' ), 7 );

SiteSettingsSchema::save( 'reading', array( 'blog_public' => false ) );
$check( 'and allowing them stores 1', (string) get_option( 'blog_public' ), '1' );

if ( defined( 'WP_HOME' ) ) {
	$before = get_option( 'home' );
	SiteSettingsSchema::save( 'general', array( 'home' => 'https://elsewhere.test' ) );
	$check( 'an address fixed by a constant is not changed', get_option( 'home' ), $before );
}

SiteSettingsSchema::save( 'discussion', array( 'default_comment_status' => false, 'thread_comments' => true, 'comment_max_links' => '3' ) );
$check( 'a two-word option stores the word', get_option( 'default_comment_status' ), 'closed' );
$check( 'a plain checkbox stores 1', (string) get_option( 'thread_comments' ), '1' );
$check( 'the links limit is stored', (int) get_option( 'comment_max_links' ), 3 );

SiteSettingsSchema::save( 'discussion', array( 'default_comment_status' => true ) );
$check( 'and the other word when turned on', get_option( 'default_comment_status' ), 'open' );

SiteSettingsSchema::save( 'media', array( 'thumbnail_size_w' => '120', 'thumbnail_crop' => false ) );
$check( 'an image size is stored', (int) get_option( 'thumbnail_size_w' ), 120 );
$check( 'cropping is turned off', (bool) get_option( 'thumbnail_crop' ), false );

$result = SiteSettingsSchema::save( 'permalink', array( 'permalink_structure' => '/%year%/%postname%/', 'category_base' => 'topics', 'tag_base' => '' ) );
$check( 'the permalink structure is stored', get_option( 'permalink_structure' ), '/%year%/%postname%/' );
// `WP_Rewrite::set_category_base()` is given '/topics', as on the native screen; core stores it without the slash.
$check( 'a base is stored as core stores it', get_option( 'category_base' ), 'topics' );
$check( 'no errors for a valid structure', $result['errors'], array() );
$check( 'the rules were rewritten for it', is_array( get_option( 'rewrite_rules' ) ) && (bool) get_option( 'rewrite_rules' ), true );

$result = SiteSettingsSchema::save( 'permalink', array( 'permalink_structure' => '/posts/' ) );
$check( 'a structure without a tag is refused', isset( $result['errors']['permalink_structure'] ), true );
$check( 'and the stored one is kept', get_option( 'permalink_structure' ), '/%year%/%postname%/' );

SiteSettingsSchema::save( 'permalink', array( 'permalink_structure' => '' ) );
$check( 'plain permalinks are an empty structure', get_option( 'permalink_structure' ), '' );

/*
 * 3. The REST route.
 */
$request = new WP_REST_Request( 'GET', '/flexify-dashboard/v1/site-settings/reading' );
$response = rest_do_request( $request );
$check( 'GET answers the schema', $response->get_status() . ':' . $response->get_data()['screen'], '200:reading' );

$request = new WP_REST_Request( 'POST', '/flexify-dashboard/v1/site-settings/reading' );
$request->set_body_params( array( 'values' => array( 'posts_per_rss' => 12 ) ) );
$response = rest_do_request( $request );
$check( 'POST stores and answers with the stored value', $response->get_status() . ':' . get_option( 'posts_per_rss' ), '200:12' );

$check( 'an unknown screen is refused', rest_do_request( new WP_REST_Request( 'GET', '/flexify-dashboard/v1/site-settings/nope' ) )->get_status(), 400 );

$response = rest_do_request( new WP_REST_Request( 'POST', '/flexify-dashboard/v1/site-settings/privacy/page' ) );
$policy = get_post( (int) get_option( 'wp_page_for_privacy_policy' ) );
$check( 'the privacy page is created as a draft and chosen', $response->get_status() . ':' . ( $policy ? $policy->post_status . ':' . $policy->post_type : 'none' ), '200:draft:page' );
$check( 'and the answer carries it', (int) ( $response->get_data()['privacy_page']['id'] ?? 0 ), $policy ? $policy->ID : -1 );

wp_set_current_user( 0 );
$check( 'a visitor is refused', rest_do_request( new WP_REST_Request( 'GET', '/flexify-dashboard/v1/site-settings/general' ) )->get_status(), 401 );

$wpdb->query( 'ROLLBACK' );
wp_cache_flush();

echo "Result: {$pass} passed, {$fail} failed\n";

if ( $fail ) {
	exit( 1 );
}
