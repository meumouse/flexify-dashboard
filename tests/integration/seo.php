<?php
/**
 * Integration test of the SEO plugins integration: `seo/form`, `seo/values` and `seo/preview`,
 * against whichever of Rank Math, Yoast SEO and All in One SEO the site runs.
 *
 * Usage: wp eval-file wp-content/plugins/flexify-dashboard/tests/integration/seo.php
 * Runs inside a database transaction that is rolled back at the end. Needs one SEO plugin active.
 */

use MeuMouse\Flexify_Dashboard\Integrations\SEO\Providers;

defined( 'ABSPATH' ) || exit;

$provider = Providers::active();

if ( ! $provider ) {
	echo "SKIP No SEO plugin the panel can talk to is active.\n";
	return;
}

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
	echo ( $ok ? '  PASS ' : '  FAIL ' ) . $label . ' => ' . ( is_scalar( $actual ) ? var_export( $actual, true ) : wp_json_encode( $actual ) ) . ( $ok ? '' : ' (expected ' . wp_json_encode( $expected ) . ')' ) . "\n";
};

$call = function ( $method, $route, array $params = array() ) {
	$request = new WP_REST_Request( $method, '/flexify-dashboard/v1/' . $route );

	if ( 'GET' === $method ) {
		$request->set_query_params( $params );
	} else {
		$request->set_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $params ) );
	}

	return rest_do_request( $request );
};

// What each plugin calls the title of the post, and how the test finds a stored value.
$dialect = array(
	'rank-math' => array(
		'variable' => '%title%',
		'stored' => function ( $post_id, $key ) {
			$keys = array( 'title' => 'rank_math_title', 'description' => 'rank_math_description', 'focus_keyword' => 'rank_math_focus_keyword', 'canonical' => 'rank_math_canonical_url', 'social_title' => 'rank_math_facebook_title' );

			return (string) get_post_meta( $post_id, $keys[ $key ], true );
		},
		'noindex' => function ( $post_id ) {
			return in_array( 'noindex', (array) get_post_meta( $post_id, 'rank_math_robots', true ), true );
		},
		'term_title' => function ( $term_id ) {
			return (string) get_term_meta( $term_id, 'rank_math_title', true );
		},
	),
	'yoast' => array(
		'variable' => '%%title%%',
		'stored' => function ( $post_id, $key ) {
			$keys = array( 'title' => 'title', 'description' => 'metadesc', 'focus_keyword' => 'focuskw', 'canonical' => 'canonical', 'social_title' => 'opengraph-title' );

			return (string) WPSEO_Meta::get_value( $keys[ $key ], $post_id );
		},
		'noindex' => function ( $post_id ) {
			return '1' === WPSEO_Meta::get_value( 'meta-robots-noindex', $post_id );
		},
		'term_title' => function ( $term_id, $taxonomy ) {
			return (string) WPSEO_Taxonomy_Meta::get_term_meta( $term_id, $taxonomy, 'title' );
		},
	),
	'aioseo' => array(
		'variable' => '#post_title',
		'stored' => function ( $post_id, $key ) {
			$columns = array( 'title' => 'title', 'description' => 'description', 'focus_keyword' => 'focus_keyword', 'canonical' => 'canonical_url', 'social_title' => 'og_title' );

			return (string) AIOSEO\Plugin\Common\Models\Post::getPost( $post_id )->{ $columns[ $key ] };
		},
		'noindex' => function ( $post_id ) {
			$row = AIOSEO\Plugin\Common\Models\Post::getPost( $post_id );

			return ! $row->robots_default && (bool) $row->robots_noindex;
		},
		'term_title' => null,
	),
);
$plugin = $dialect[ $provider->id() ];
$variable = $plugin['variable'];

echo 'Provider: ' . $provider->id() . "\n";

$post_id = (int) wp_insert_post( array( 'post_title' => 'FD SEO post', 'post_content' => '<p>The first paragraph of the post, which a search engine would take.</p>', 'post_status' => 'publish' ) );
$target = array( 'object' => 'post', 'id' => $post_id );

echo "Form\n";

$form = $call( 'GET', 'seo/form', $target )->get_data();
$check( 'the form names the plugin', $form['plugin']['id'], $provider->id() );
$check( 'no other SEO plugin beside it', $form['others'], array() );
$check( 'a post is supported', $form['supported'], true );
$check( 'an administrator edits every part', $form['sections'], array( 'general' => true, 'advanced' => true, 'social' => true ) );
$check( 'nothing stored yet', array( $form['values']['title'], $form['values']['description'], $form['values']['robots']['index'] ), array( '', '', 'default' ) );
$check( 'the template of the post type is said', '' !== $form['templates']['title'], true );
$check( 'the preview resolves the template', false !== strpos( $form['preview']['title'], 'FD SEO post' ), true );
$check( 'the preview has no variable left', false === strpos( $form['preview']['title'], '%' ) && false === strpos( $form['preview']['title'], '#post' ), true );
$check( 'the description falls back to the content', 0 === strpos( $form['preview']['description'], 'The first paragraph' ), true );
$check( 'the preview has the address', $form['preview']['url'], get_permalink( $post_id ) );
$check( 'the form says what the preview was resolved against', $form['subject'], array( 'title' => 'FD SEO post', 'excerpt' => '' ) );

echo "Save\n";

$values = array(
	'title' => "Custom {$variable} title",
	'description' => 'A description <b>with</b> markup.',
	'focus_keyword' => 'panel',
	'cornerstone' => true,
	'canonical' => 'https://example.test/original',
	'robots' => array( 'index' => 'noindex', 'nofollow' => true, 'noarchive' => false, 'nosnippet' => false, 'noimageindex' => false ),
	'social' => array( 'title' => 'Shared title', 'description' => 'Shared description', 'image' => 'https://example.test/image.jpg', 'image_id' => 0 ),
);
$response = $call( 'POST', 'seo/values', $target + array( 'values' => $values ) );
$saved = $response->get_data();
$check( 'the save answers the form', $response->get_status(), 200 );
$check( 'the title is stored with its variable', $plugin['stored']( $post_id, 'title' ), "Custom {$variable} title" );
$check( 'markup is stripped from the description', $plugin['stored']( $post_id, 'description' ), 'A description with markup.' );
$check( 'the focus keyword is stored', $plugin['stored']( $post_id, 'focus_keyword' ), 'panel' );
$check( 'the canonical is stored', $plugin['stored']( $post_id, 'canonical' ), 'https://example.test/original' );
$check( 'the social title is stored', $plugin['stored']( $post_id, 'social_title' ), 'Shared title' );
$check( 'noindex is stored', $plugin['noindex']( $post_id ), true );
$check( 'the form reads everything back', array_intersect_key( $saved['values'], $values ), array_merge( $values, array( 'description' => 'A description with markup.' ) ) );
$check( 'the preview resolves the variable of the title', $saved['preview']['title'], 'Custom FD SEO post title' );
$check( 'the preview shows the description', $saved['preview']['description'], 'A description with markup.' );

echo "Partial save\n";

$call( 'POST', 'seo/values', $target + array( 'values' => array( 'description' => 'Only this changed.' ) ) );
$after = $call( 'GET', 'seo/form', $target )->get_data()['values'];
$check( 'a key left out keeps what is stored', array( $after['title'], $after['canonical'], $after['robots']['index'], $after['social']['title'] ), array( "Custom {$variable} title", 'https://example.test/original', 'noindex', 'Shared title' ) );
$check( 'the key sent is stored', $after['description'], 'Only this changed.' );

echo "Clearing\n";

$call( 'POST', 'seo/values', $target + array( 'values' => array( 'title' => '', 'canonical' => '', 'cornerstone' => false, 'robots' => array( 'index' => 'default' ), 'social' => array( 'title' => '', 'description' => '', 'image' => '', 'image_id' => 0 ) ) ) );
$cleared = $call( 'GET', 'seo/form', $target )->get_data();
$check( 'an empty title follows the template again', array( $cleared['values']['title'], false !== strpos( $cleared['preview']['title'], 'FD SEO post' ) ), array( '', true ) );
$check( 'robots follow the post type again', $cleared['values']['robots'], array( 'index' => 'default', 'nofollow' => false, 'noarchive' => false, 'nosnippet' => false, 'noimageindex' => false ) );
$check( 'the rest is empty', array( $cleared['values']['canonical'], $cleared['values']['cornerstone'], $cleared['values']['social']['title'] ), array( '', false, '' ) );

echo "Preview\n";

$preview = $call( 'POST', 'seo/preview', $target + array( 'title' => "{$variable} | typed", 'description' => '', 'draft' => array( 'title' => 'Not saved yet', 'excerpt' => 'An excerpt typed on the form.' ) ) )->get_data();
$check( 'the variable reads the title on the form, not the stored one', $preview['title'], 'Not saved yet | typed' );
$check( 'the description falls back to the excerpt on the form', $preview['description'], 'An excerpt typed on the form.' );
$check( 'nothing was stored by the preview', get_post( $post_id )->post_title, 'FD SEO post' );

$new = $call( 'POST', 'seo/preview', array( 'object' => 'post', 'id' => 0, 'type' => 'post', 'title' => '', 'description' => '', 'draft' => array( 'title' => 'Brand new' ) ) );
$check( 'a post that does not exist yet has a preview', array( $new->get_status(), false !== strpos( (string) $new->get_data()['title'], 'Brand new' ) ), array( 200, true ) );

$empty = $call( 'GET', 'seo/form', array( 'object' => 'post', 'id' => 0, 'type' => 'post' ) )->get_data();
$check( 'and a form with nothing stored', array( $empty['supported'], $empty['values']['title'], $empty['scores'] ), array( true, '', array() ) );

echo "Permissions\n";

$author = (int) wp_insert_user( array( 'user_login' => 'fd_seo_author', 'user_pass' => wp_generate_password(), 'user_email' => 'fd-seo-author@example.test', 'role' => 'author' ) );
$subscriber = (int) wp_insert_user( array( 'user_login' => 'fd_seo_subscriber', 'user_pass' => wp_generate_password(), 'user_email' => 'fd-seo-subscriber@example.test', 'role' => 'subscriber' ) );
$own = (int) wp_insert_post( array( 'post_title' => 'FD SEO own', 'post_status' => 'draft', 'post_author' => $author ) );

wp_set_current_user( $subscriber );
$check( 'who cannot edit the post gets no form', $call( 'GET', 'seo/form', $target )->get_status(), 403 );
$check( 'nor a save', $call( 'POST', 'seo/values', $target + array( 'values' => array( 'title' => 'x' ) ) )->get_status(), 403 );

wp_set_current_user( $author );
$check( 'an author gets no form of a post of someone else', $call( 'GET', 'seo/form', $target )->get_status(), 403 );
$sections = $call( 'GET', 'seo/form', array( 'object' => 'post', 'id' => $own ) )->get_data()['sections'];
$call( 'POST', 'seo/values', array( 'object' => 'post', 'id' => $own, 'values' => array( 'title' => 'By the author', 'canonical' => 'https://example.test/author', 'social' => array( 'title' => 'Author shared' ) ) ) );
$check( 'what an author may edit is stored', $plugin['stored']( $own, 'title' ), $sections['general'] ? 'By the author' : '' );
$check( 'a part the plugin keeps from the author is not', $plugin['stored']( $own, 'canonical' ), $sections['advanced'] ? 'https://example.test/author' : '' );
$check( 'the social part follows its own rule', $plugin['stored']( $own, 'social_title' ), $sections['social'] ? 'Author shared' : '' );

wp_set_current_user( 1 );

echo "Terms\n";

$term = wp_insert_term( 'FD SEO category', 'category', array( 'description' => 'What the category is about.' ) );
$term_target = array( 'object' => 'term', 'id' => (int) $term['term_id'] );
$term_form = $call( 'GET', 'seo/form', $term_target )->get_data();

if ( ! $plugin['term_title'] ) {
	$check( 'a term is not supported by this plugin', $term_form['supported'], false );
} else {
	$check( 'a term is supported', $term_form['supported'], true );
	$check( 'its preview names the term', false !== strpos( $term_form['preview']['title'], 'FD SEO category' ), true );
	$saved_term = $call( 'POST', 'seo/values', $term_target + array( 'values' => array( 'title' => 'Term title', 'description' => 'Term description', 'robots' => array( 'index' => 'noindex' ) ) ) )->get_data();
	$check( 'the title of a term is stored', $plugin['term_title']( (int) $term['term_id'], 'category' ), 'Term title' );
	$check( 'and read back', array( $saved_term['values']['title'], $saved_term['values']['description'], $saved_term['values']['robots']['index'] ), array( 'Term title', 'Term description', 'noindex' ) );
	$call( 'POST', 'seo/values', $term_target + array( 'values' => array( 'description' => 'Changed' ) ) );
	$check( 'a partial save of a term keeps the rest', $plugin['term_title']( (int) $term['term_id'], 'category' ), 'Term title' );
}

echo "Overview\n";

$before = $call( 'GET', 'seo/overview' )->get_data();
$bare = (int) wp_insert_post( array( 'post_title' => 'FD SEO bare', 'post_content' => 'Nothing set.', 'post_status' => 'publish' ) );
$after_bare = $call( 'GET', 'seo/overview' )->get_data();
$check( 'the overview names the plugin', $before['plugin']['id'], $provider->id() );
$check( 'it counts posts, not patterns', array( in_array( 'post', $before['post_types'], true ), in_array( 'wp_block', $before['post_types'], true ) ), array( true, false ) );
$check( 'a published post is one more item', $after_bare['total'], $before['total'] + 1 );
$check( 'with no description of its own', $after_bare['missing_description'], $before['missing_description'] + 1 );
$check( 'and no score yet', null === $after_bare['scores'] ? null : $after_bare['scores']['none'], null === $before['scores'] ? null : $before['scores']['none'] + 1 );
$check( 'the bands add up to the total', null === $after_bare['scores'] ? $after_bare['total'] : array_sum( $after_bare['scores'] ), $after_bare['total'] );
$call( 'POST', 'seo/values', array( 'object' => 'post', 'id' => $bare, 'values' => array( 'description' => 'Now it has one.' ) ) );
$check( 'a description stored takes it off the count', $call( 'GET', 'seo/overview' )->get_data()['missing_description'], $before['missing_description'] );
wp_set_current_user( $subscriber );
$check( 'who writes nothing gets no overview', $call( 'GET', 'seo/overview' )->get_status(), 403 );
wp_set_current_user( 1 );

echo "Edges\n";

$check( 'an object that does not exist answers 403 or 404', in_array( $call( 'GET', 'seo/form', array( 'object' => 'post', 'id' => 99999999 ) )->get_status(), array( 403, 404 ), true ), true );
$check( 'an unknown object is refused', $call( 'GET', 'seo/form', array( 'object' => 'user', 'id' => 1 ) )->get_status(), 400 );
$check( 'values of an object with no id are refused', $call( 'POST', 'seo/values', array( 'object' => 'post', 'id' => 0, 'type' => 'post', 'values' => array( 'title' => 'x' ) ) )->get_status(), 400 );
$check( 'a post type the plugin does not edit is not supported', $call( 'GET', 'seo/form', array( 'object' => 'post', 'id' => (int) wp_insert_post( array( 'post_type' => 'wp_block', 'post_title' => 'FD SEO pattern', 'post_status' => 'publish' ) ) ) )->get_data()['supported'], false );

echo "Front end\n";

update_post_meta( $post_id, 'fd_meta_description', 'The description of the panel itself.' );
$GLOBALS['wp_query'] = new WP_Query( array( 'p' => $post_id ) );
ob_start();
MeuMouse\Flexify_Dashboard\Rest\PostEditorSEO::output_seo_meta_tags();
$check( 'the panel prints no tags of its own beside the plugin', ob_get_clean(), '' );
$check( 'nor changes the title of the document', MeuMouse\Flexify_Dashboard\Rest\PostEditorSEO::modify_document_title( array( 'title' => 'Kept' ) ), array( 'title' => 'Kept' ) );
wp_reset_query();

$wpdb->query( 'ROLLBACK' );

echo "\n{$pass} passed, {$fail} failed\n";
