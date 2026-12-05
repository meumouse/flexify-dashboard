<?php
/**
 * Integration test of the Advanced Custom Fields integration: `acf/form`, `acf/validate` and
 * `acf/values`.
 *
 * Usage: wp eval-file wp-content/plugins/flexify-dashboard/tests/integration/acf.php
 * Runs inside a database transaction that is rolled back at the end. Needs ACF active.
 */

use MeuMouse\Flexify_Dashboard\Integrations\ACF\ACF;
use MeuMouse\Flexify_Dashboard\Integrations\ACF\Adapter;

defined( 'ABSPATH' ) || exit;

if ( ! Adapter::is_available() ) {
	echo "SKIP Advanced Custom Fields is not active.\n";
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

$fixture = require dirname( __DIR__, 2 ) . '/app/e2e/support/acf-groups.php';

foreach ( $fixture['field_groups'] as $group ) {
	// Local groups: registered for this request only, nothing to clean up.
	acf_add_local_field_group( $group );
}

$member = wp_insert_user( array( 'user_login' => 'fd_acf_member', 'user_email' => 'acf-member@example.test', 'user_pass' => wp_generate_password(), 'role' => 'subscriber' ) );
$editor = wp_insert_user( array( 'user_login' => 'fd_acf_editor', 'user_email' => 'acf-editor@example.test', 'user_pass' => wp_generate_password(), 'role' => 'editor' ) );

echo "Form\n";

$form = $call( 'GET', 'acf/form', array( 'object' => 'user', 'id' => $member ) );
$data = $form->get_data();
$fields = array_column( $data['groups'][0]['fields'] ?? array(), null, 'key' );
$values = (array) $data['values'];

$check( 'the form of a user answers', $form->get_status(), 200 );
$check( 'with the group located at users', wp_list_pluck( $data['groups'], 'key' ), array( 'group_fd_e2e_user' ) );
$check( 'the name is the meta name, not the input name', $fields['field_fd_nickname']['name'], 'fd_nickname' );
$check( 'required, width and instructions travel', array( $fields['field_fd_nickname']['required'], $fields['field_fd_nickname']['width'], $fields['field_fd_nickname']['instructions'] ), array( true, 50, 'Printed on the badge.' ) );
$check( 'choices keep their order', $fields['field_fd_color']['choices'], array( array( 'value' => 'red', 'label' => 'Red' ), array( 'value' => 'green', 'label' => 'Green' ), array( 'value' => 'blue', 'label' => 'Blue' ) ) );
$check( 'conditional logic is a list of groups of rules', $fields['field_fd_vip_note']['conditional_logic'], array( array( array( 'field' => 'field_fd_vip', 'operator' => '==', 'value' => '1' ) ) ) );
$check( 'a group carries its sub fields', wp_list_pluck( $fields['field_fd_address']['sub_fields'], 'key' ), array( 'field_fd_street', 'field_fd_city' ) );
$check( 'a message keeps its formatting', $fields['field_fd_help']['message'], 'Fields of the <strong>e2e</strong> fixture.' );
$check( 'layout fields hold no value', array_intersect( array( 'field_fd_tab_basic', 'field_fd_help', 'field_fd_more' ), array_keys( $values ) ), array() );
$check( 'nothing stored answers the default', array( $values['field_fd_seats'], $values['field_fd_size'], $values['field_fd_vip'], $values['field_fd_colors'] ), array( '2', 'm', false, array() ) );
$check( 'every field of the group is drawn', $data['undrawn'], array() );

$new = $call( 'GET', 'acf/form', array( 'object' => 'user', 'id' => 0 ) )->get_data();
$check( 'a user being created has the same group, with defaults', array( wp_list_pluck( $new['groups'], 'key' ), ( (array) $new['values'] )['field_fd_accent'] ), array( array( 'group_fd_e2e_user' ), '#3366ff' ) );

$editor_form = $call( 'GET', 'acf/form', array( 'object' => 'user', 'id' => $editor ) )->get_data();
$check( 'a rule on the role adds its group', wp_list_pluck( $editor_form['groups'], 'key' ), array( 'group_fd_e2e_user', 'group_fd_e2e_undrawn' ) );
$check( 'a type the panel does not draw is listed, without a value', array( $editor_form['undrawn'], isset( ( (array) $editor_form['values'] )['field_fd_place'] ) ), array( array( array( 'key' => 'field_fd_place', 'label' => 'Place', 'type' => 'google_map' ) ), false ) );

echo "Validation\n";

$invalid = $call( 'POST', 'acf/validate', array( 'object' => 'user', 'id' => $member, 'values' => array( 'field_fd_nickname' => '', 'field_fd_contact' => 'not-an-email', 'field_fd_seats' => 99, 'field_fd_address' => array( 'field_fd_street' => 'Main', 'field_fd_city' => '' ) ) ) );
$check( 'values that are not valid answer 422', $invalid->get_status(), 422 );
$check( 'with a message for each field, the one inside a group included', array_keys( $invalid->get_data()['data']['fields'] ), array( 'field_fd_nickname', 'field_fd_contact', 'field_fd_seats', 'field_fd_city' ) );
$check( 'and nothing is stored', get_user_meta( $member, 'fd_contact', true ), '' );

$check( 'valid values answer 200', $call( 'POST', 'acf/validate', array( 'object' => 'user', 'id' => $member, 'values' => array( 'field_fd_nickname' => 'Ana' ) ) )->get_status(), 200 );

add_action(
	'acf/validate_save_post',
	function () {
		// phpcs:ignore WordPress.Security.NonceVerification.Missing -- test.
		if ( 'forbidden' === ( $_POST['acf']['field_fd_nickname'] ?? '' ) ) {
			acf_add_validation_error( 'acf[field_fd_nickname]', 'Pick another name.' );
		}
	}
);
$check( 'a rule of the site on acf/validate_save_post is heard', $call( 'POST', 'acf/validate', array( 'object' => 'user', 'id' => $member, 'values' => array( 'field_fd_nickname' => 'forbidden' ) ) )->get_data()['data']['fields'], array( 'field_fd_nickname' => 'Pick another name.' ) );

echo "Save\n";

$saved_hook = array();
add_action(
	'acf/save_post',
	function ( $post_id ) use ( &$saved_hook ) {
		$saved_hook[] = $post_id;
	},
	20
);

$sent = array(
	'field_fd_nickname' => 'Ana "the\\boss"',
	'field_fd_contact'  => 'ana@example.test',
	'field_fd_seats'    => 3,
	'field_fd_colors'   => array( 'red', 'blue' ),
	'field_fd_tags'     => array( 'music' ),
	'field_fd_vip'      => true,
	'field_fd_joined'   => '2026-02-28',
	'field_fd_meeting'  => '2026-03-01T14:30',
	'field_fd_alarm'    => '07:15',
	'field_fd_address'  => array( 'field_fd_street' => 'Main St', 'field_fd_city' => 'Recife' ),
	'field_fd_place'    => array( 'address' => 'nowhere' ),
	'field_unknown'     => 'x',
);

$saved = $call( 'POST', 'acf/values', array( 'object' => 'user', 'id' => $member, 'values' => $sent ) );
$after = (array) $saved->get_data()['values'];

$check( 'valid values are stored', $saved->get_status(), 200 );
$check( 'quotes and backslashes survive', get_user_meta( $member, 'fd_nickname', true ), 'Ana "the\\boss"' );
$check( 'the reference to the field is stored beside the value', get_user_meta( $member, '_fd_nickname', true ), 'field_fd_nickname' );
$check( 'a date is stored the way ACF stores it', array( get_user_meta( $member, 'fd_joined', true ), get_user_meta( $member, 'fd_meeting', true ), get_user_meta( $member, 'fd_alarm', true ) ), array( '20260228', '2026-03-01 14:30:00', '07:15:00' ) );
$check( 'a switch is stored as 1', (string) get_user_meta( $member, 'fd_vip', true ), '1' );
$check( 'a list is stored as a list', get_user_meta( $member, 'fd_colors', true ), array( 'red', 'blue' ) );
$check( 'a group is stored field by field', array( get_user_meta( $member, 'fd_address_fd_street', true ), get_user_meta( $member, 'fd_address_fd_city', true ) ), array( 'Main St', 'Recife' ) );
$check( 'get_field() reads what was stored', get_field( 'fd_joined', 'user_' . $member ), '28/02/2026' );
$check( 'the answer is the form as it is now', array( $after['field_fd_joined'], $after['field_fd_meeting'], $after['field_fd_alarm'], $after['field_fd_vip'], $after['field_fd_seats'] ), array( '2026-02-28', '2026-03-01T14:30', '07:15', true, '3' ) );
$check( 'acf/save_post fired for the user', $saved_hook, array( 'user_' . $member ) );
$check( 'a field of a group that is not located here is not written', get_user_meta( $member, 'fd_place', true ), '' );
$check( 'nor a key that is no field', get_user_meta( $member, 'field_unknown', true ), '' );
$check( 'what was not sent stays as it was', $after['field_fd_size'], 'm' );

$check( 'an object being created cannot be saved before it exists', $call( 'POST', 'acf/values', array( 'object' => 'user', 'id' => 0, 'values' => array( 'field_fd_nickname' => 'x' ) ) )->get_status(), 400 );

echo "The native handlers stay quiet\n";

wp_update_user( array( 'ID' => $member, 'first_name' => 'Ana' ) );
$check( 'updating the user through WordPress keeps the fields', get_user_meta( $member, 'fd_nickname', true ), 'Ana "the\\boss"' );

echo "Terms\n";

$term = wp_insert_term( 'FD ACF term', 'category' );
$term_id = (int) $term['term_id'];

$check( 'a term being created asks by taxonomy', wp_list_pluck( $call( 'GET', 'acf/form', array( 'object' => 'term', 'id' => 0, 'context' => array( 'taxonomy' => 'category' ) ) )->get_data()['groups'], 'key' ), array( 'group_fd_e2e_term' ) );
$check( 'another taxonomy has no group', $call( 'GET', 'acf/form', array( 'object' => 'term', 'id' => 0, 'context' => array( 'taxonomy' => 'post_tag' ) ) )->get_data()['groups'], array() );
$check( 'an unknown taxonomy is refused', $call( 'GET', 'acf/form', array( 'object' => 'term', 'id' => 0, 'context' => array( 'taxonomy' => 'nope' ) ) )->get_status(), 403 );

$call( 'POST', 'acf/values', array( 'object' => 'term', 'id' => $term_id, 'values' => array( 'field_fd_term_tagline' => 'Hello', 'field_fd_term_featured' => true ) ) );
$check( 'a term stores its fields as term meta', array( get_term_meta( $term_id, 'fd_term_tagline', true ), (string) get_term_meta( $term_id, 'fd_term_featured', true ) ), array( 'Hello', '1' ) );

wp_update_term( $term_id, 'category', array( 'description' => 'Changed' ) );
$check( 'updating the term through WordPress keeps the fields', get_term_meta( $term_id, 'fd_term_tagline', true ), 'Hello' );

echo "Fields that point at something else\n";

register_taxonomy( 'fd_e2e_genre', 'post' );

$genre = (int) wp_insert_term( 'FD ACF genre', 'fd_e2e_genre' )['term_id'];
$lead = wp_insert_post( array( 'post_title' => 'FD ACF lead & co', 'post_status' => 'publish', 'post_type' => 'post' ) );
$other = wp_insert_post( array( 'post_title' => 'FD ACF other', 'post_status' => 'publish', 'post_type' => 'post' ) );
$page = wp_insert_post( array( 'post_title' => 'FD ACF page', 'post_status' => 'publish', 'post_type' => 'page' ) );
$image = wp_insert_attachment( array( 'post_title' => 'FD ACF cover', 'post_mime_type' => 'image/png', 'post_status' => 'inherit' ) );
$at_genre = array( 'object' => 'term', 'id' => $genre );

$links = $call( 'GET', 'acf/form', $at_genre )->get_data();
$link_fields = array_column( $links['groups'][0]['fields'] ?? array(), null, 'key' );

$check( 'every one of those types is drawn', $links['undrawn'], array() );
$check( 'a field says whether it holds one or many', array( $link_fields['field_fd_genre_post']['many'], $link_fields['field_fd_genre_pages']['many'], $link_fields['field_fd_genre_picks']['many'], $link_fields['field_fd_genre_topics']['many'], $link_fields['field_fd_genre_owner']['many'] ), array( false, true, true, true, false ) );
$check( 'nothing stored is an empty value of the right shape', array( ( (array) $links['values'] )['field_fd_genre_post'], ( (array) $links['values'] )['field_fd_genre_picks'], (array) ( (array) $links['values'] )['field_fd_genre_site'] ), array( '', array(), array( 'title' => '', 'url' => '', 'target' => '' ) ) );

$found = $call( 'GET', 'acf/choices', $at_genre + array( 'field' => 'field_fd_genre_post', 'search' => 'FD ACF' ) )->get_data();
$check( 'the choices of a post object are searched, with the title as text', in_array( array( 'value' => (string) $lead, 'label' => 'FD ACF lead & co' ), array_map( function ( $item ) { return array( 'value' => $item['value'], 'label' => $item['label'] ); }, $found['items'] ), true ), true );
$check( 'and only within the post types of the field', in_array( (string) $page, wp_list_pluck( $found['items'], 'value' ), true ), false );

add_filter( 'acf/fields/post_object/query', function ( $args ) use ( $other ) { $args['post__in'] = array( $other ); return $args; } );
$check( "a site's filter on the query narrows the choices", wp_list_pluck( $call( 'GET', 'acf/choices', $at_genre + array( 'field' => 'field_fd_genre_post' ) )->get_data()['items'], 'value' ), array( (string) $other ) );
remove_all_filters( 'acf/fields/post_object/query' );

$check( 'a page link is searched too', wp_list_pluck( $call( 'GET', 'acf/choices', $at_genre + array( 'field' => 'field_fd_genre_pages', 'search' => 'FD ACF page' ) )->get_data()['items'], 'value' ), array( (string) $page ) );
$check( 'a user field lists the roles of the field', in_array( (string) $editor, wp_list_pluck( $call( 'GET', 'acf/choices', $at_genre + array( 'field' => 'field_fd_genre_owner' ) )->get_data()['items'], 'value' ), true ) && ! in_array( (string) $member, wp_list_pluck( $call( 'GET', 'acf/choices', $at_genre + array( 'field' => 'field_fd_genre_owner' ) )->get_data()['items'], 'value' ), true ), true );
$check( 'a taxonomy field lists its terms', in_array( (string) $term_id, wp_list_pluck( $call( 'GET', 'acf/choices', $at_genre + array( 'field' => 'field_fd_genre_topics', 'search' => 'FD ACF term' ) )->get_data()['items'], 'value' ), true ), true );
$check( 'a field that points at nothing has no choices', $call( 'GET', 'acf/choices', $at_genre + array( 'field' => 'field_fd_genre_about' ) )->get_status(), 404 );
$check( 'nor a field of another object', $call( 'GET', 'acf/choices', $at_genre + array( 'field' => 'field_fd_nickname' ) )->get_status(), 404 );

$stored = $call(
	'POST',
	'acf/values',
	$at_genre + array(
		'values' => array(
			'field_fd_genre_about' => '<p>Hello <strong>there</strong></p>',
			'field_fd_genre_cover' => (string) $image,
			'field_fd_genre_site' => array( 'title' => 'Site', 'url' => 'https://example.test/a', 'target' => '_blank' ),
			'field_fd_genre_video' => 'https://example.test/video',
			'field_fd_genre_post' => (string) $lead,
			'field_fd_genre_pages' => array( (string) $page ),
			'field_fd_genre_picks' => array( (string) $other, (string) $lead ),
			'field_fd_genre_topics' => array( (string) $term_id ),
			'field_fd_genre_owner' => (string) $editor,
		),
	)
);
$after = (array) $stored->get_data()['values'];
$refs = (array) $stored->get_data()['refs'];

$check( 'they are stored', $stored->get_status(), 200 );
$check( 'an id as ACF stores it', array( (int) get_term_meta( $genre, 'fd_genre_cover', true ), (int) get_term_meta( $genre, 'fd_genre_post', true ), (int) get_term_meta( $genre, 'fd_genre_owner', true ) ), array( $image, $lead, $editor ) );
$check( 'a list in its order', array_map( 'intval', (array) get_term_meta( $genre, 'fd_genre_picks', true ) ), array( $other, $lead ) );
$check( 'a link as its three parts', get_term_meta( $genre, 'fd_genre_site', true ), array( 'title' => 'Site', 'url' => 'https://example.test/a', 'target' => '_blank' ) );
$check( 'and read back in the shape the panel edits', array( $after['field_fd_genre_about'], $after['field_fd_genre_cover'], $after['field_fd_genre_post'], $after['field_fd_genre_pages'], $after['field_fd_genre_picks'], $after['field_fd_genre_topics'], $after['field_fd_genre_owner'], (array) $after['field_fd_genre_site'] ), array( '<p>Hello <strong>there</strong></p>', (string) $image, (string) $lead, array( (string) $page ), array( (string) $other, (string) $lead ), array( (string) $term_id ), (string) $editor, array( 'title' => 'Site', 'url' => 'https://example.test/a', 'target' => '_blank' ) ) );
$check( 'with the label of what each id points at', array( $refs['field_fd_genre_cover'][0]['label'], $refs['field_fd_genre_post'][0]['label'], wp_list_pluck( $refs['field_fd_genre_picks'], 'label' ), $refs['field_fd_genre_topics'][0]['label'], $refs['field_fd_genre_owner'][0]['value'] ), array( 'FD ACF cover', 'FD ACF lead & co', array( 'FD ACF other', 'FD ACF lead & co' ), 'FD ACF term', (string) $editor ) );

$call( 'POST', 'acf/values', $at_genre + array( 'values' => array( 'field_fd_genre_post' => '', 'field_fd_genre_picks' => array(), 'field_fd_genre_site' => array( 'title' => 'x', 'url' => '', 'target' => '' ) ) ) );
$check( 'emptied, they store nothing', array( get_term_meta( $genre, 'fd_genre_post', true ), get_term_meta( $genre, 'fd_genre_picks', true ), get_term_meta( $genre, 'fd_genre_site', true ) ), array( '', '', '' ) );

// Whoever may not post unfiltered HTML has the markup cut down, as on ACF's own REST fields.
add_filter( 'acf/allow_unfiltered_html', '__return_false' );
$call( 'POST', 'acf/values', $at_genre + array( 'values' => array( 'field_fd_genre_about' => '<p>Safe</p><script>alert(1)</script>' ) ) );
remove_filter( 'acf/allow_unfiltered_html', '__return_false' );
$check( 'a script is cut out for whoever may not post it', get_term_meta( $genre, 'fd_genre_about', true ), '<p>Safe</p>alert(1)' );

echo "Comments and files\n";

register_post_type( 'fd_e2e_book', array( 'public' => true ) );

$book = wp_insert_post( array( 'post_title' => 'FD ACF book', 'post_status' => 'publish', 'post_type' => 'fd_e2e_book' ) );
$review = wp_insert_comment( array( 'comment_post_ID' => $book, 'comment_content' => 'FD ACF review', 'comment_approved' => 1 ) );
$plain = wp_insert_comment( array( 'comment_post_ID' => $lead, 'comment_content' => 'FD ACF plain', 'comment_approved' => 1 ) );
$pdf = wp_insert_attachment( array( 'post_title' => 'FD ACF pdf', 'post_mime_type' => 'application/pdf', 'post_status' => 'inherit' ) );

$check( 'a comment has the groups of the post type it is on', wp_list_pluck( $call( 'GET', 'acf/form', array( 'object' => 'comment', 'id' => $review ) )->get_data()['groups'], 'key' ), array( 'group_fd_e2e_comment' ) );
$check( 'a comment on another post type has none', $call( 'GET', 'acf/form', array( 'object' => 'comment', 'id' => $plain ) )->get_data()['groups'], array() );
$check( 'a rating out of range is refused', $call( 'POST', 'acf/values', array( 'object' => 'comment', 'id' => $review, 'values' => array( 'field_fd_comment_rating' => '9' ) ) )->get_status(), 422 );

$call( 'POST', 'acf/values', array( 'object' => 'comment', 'id' => $review, 'values' => array( 'field_fd_comment_rating' => '4', 'field_fd_comment_verified' => true ) ) );
$check( 'a comment stores its fields as comment meta', array( get_comment_meta( $review, 'fd_comment_rating', true ), (string) get_comment_meta( $review, 'fd_comment_verified', true ) ), array( '4', '1' ) );

wp_update_comment( array( 'comment_ID' => $review, 'comment_content' => 'Changed' ) );
$check( 'updating the comment through WordPress keeps the fields', get_comment_meta( $review, 'fd_comment_rating', true ), '4' );

$check( 'a file has the groups of its type', wp_list_pluck( $call( 'GET', 'acf/form', array( 'object' => 'attachment', 'id' => $pdf ) )->get_data()['groups'], 'key' ), array( 'group_fd_e2e_file' ) );
$check( 'a file of another type has none', $call( 'GET', 'acf/form', array( 'object' => 'attachment', 'id' => $image ) )->get_data()['groups'], array() );
$check( 'a post is not a file', $call( 'GET', 'acf/form', array( 'object' => 'attachment', 'id' => $lead ) )->get_status(), 404 );

$call( 'POST', 'acf/values', array( 'object' => 'attachment', 'id' => $pdf, 'values' => array( 'field_fd_file_credit' => 'Ana', 'field_fd_file_license' => 'cc' ) ) );
$check( 'a file stores its fields as post meta', array( get_post_meta( $pdf, 'fd_file_credit', true ), get_post_meta( $pdf, 'fd_file_license', true ) ), array( 'Ana', 'cc' ) );

wp_update_post( array( 'ID' => $pdf, 'post_title' => 'Changed' ) );
$check( 'updating the file through WordPress keeps the fields', get_post_meta( $pdf, 'fd_file_credit', true ), 'Ana' );

echo "Posts\n";

$marked = get_term_by( 'slug', 'e2e-acf-category', 'category' );
$marked = $marked ? (int) $marked->term_id : (int) wp_insert_term( 'E2E ACF category', 'category' )['term_id'];
$article = wp_insert_post( array( 'post_title' => 'FD ACF article', 'post_status' => 'draft', 'post_type' => 'post' ) );
$as_post = array( 'object' => 'post', 'id' => $article );

$check( 'a post outside the category has no group', $call( 'GET', 'acf/form', $as_post )->get_data()['groups'], array() );
$check( 'a draft that ticked the category has them before it is saved', wp_list_pluck( $call( 'GET', 'acf/form', $as_post + array( 'context' => array( 'post_type' => 'post', 'post_terms' => array( 'category' => array( $marked ) ) ) ) )->get_data()['groups'], 'key' ), array( 'group_fd_e2e_post', 'group_fd_e2e_post_side' ) );

$new_post = $call( 'GET', 'acf/form', array( 'object' => 'post', 'id' => 0, 'context' => array( 'post_type' => 'post', 'post_terms' => array( 'category' => array( $marked ) ) ) ) )->get_data();
$check( 'and so has a post being created', array( wp_list_pluck( $new_post['groups'], 'position' ), $new_post['groups'][0]['hide_on_screen'] ), array( array( 'normal', 'side' ), array( 'excerpt' ) ) );
$check( 'a post type that does not exist is refused', $call( 'GET', 'acf/form', array( 'object' => 'post', 'id' => 0, 'context' => array( 'post_type' => 'nope' ) ) )->get_status(), 403 );

// Values of a group that is not located at the post as stored are not written.
$call( 'POST', 'acf/values', $as_post + array( 'values' => array( 'field_fd_post_subtitle' => 'Sneaked in' ) ) );
$check( 'a field of a group the post does not have is not written', get_post_meta( $article, 'fd_post_subtitle', true ), '' );

wp_set_post_categories( $article, array( $marked ) );
$check( 'a required field of the post is asked for', $call( 'POST', 'acf/validate', $as_post + array( 'values' => array( 'field_fd_post_subtitle' => '' ) ) )->get_status(), 422 );

$call( 'POST', 'acf/values', $as_post + array( 'values' => array( 'field_fd_post_subtitle' => 'A subtitle', 'field_fd_post_badge' => 'hot' ) ) );
$check( 'a post stores its fields as post meta', array( get_post_meta( $article, 'fd_post_subtitle', true ), get_post_meta( $article, 'fd_post_badge', true ) ), array( 'A subtitle', 'hot' ) );

$check( 'a draft that unticked its last category loses the groups before it is saved', $call( 'GET', 'acf/form', $as_post + array( 'context' => array( 'post_type' => 'post', 'post_terms' => array( 'category' => '' ) ) ) )->get_data()['groups'], array() );

$rest = new WP_REST_Request( 'POST', '/wp/v2/posts/' . $article );
$rest->set_header( 'Content-Type', 'application/json' );
$rest->set_body( wp_json_encode( array( 'title' => 'Changed', 'status' => 'publish' ) ) );
$check( 'saving the post through the REST API keeps the fields', array( rest_do_request( $rest )->get_status(), get_post_meta( $article, 'fd_post_subtitle', true ) ), array( 200, 'A subtitle' ) );

if ( taxonomy_exists( 'product_cat' ) ) {
	echo "Products\n";

	$shelf = get_term_by( 'slug', 'e2e-acf-shelf', 'product_cat' );
	$shelf = $shelf ? (int) $shelf->term_id : (int) wp_insert_term( 'E2E ACF shelf', 'product_cat' )['term_id'];
	$item = wp_insert_post( array( 'post_title' => 'FD ACF product', 'post_status' => 'draft', 'post_type' => 'product' ) );

	$check( 'a product being created in the category has the group', wp_list_pluck( $call( 'GET', 'acf/form', array( 'object' => 'post', 'id' => 0, 'context' => array( 'post_type' => 'product', 'post_terms' => array( 'product_cat' => array( $shelf ) ) ) ) )->get_data()['groups'], 'key' ), array( 'group_fd_e2e_product' ) );
	$check( 'and one outside it does not', $call( 'GET', 'acf/form', array( 'object' => 'post', 'id' => $item ) )->get_data()['groups'], array() );

	wp_set_object_terms( $item, array( $shelf ), 'product_cat' );
	$call( 'POST', 'acf/values', array( 'object' => 'post', 'id' => $item, 'values' => array( 'field_fd_product_origin' => 'Recife', 'field_fd_product_fragile' => true ) ) );
	$check( 'a product stores its fields as post meta', array( get_post_meta( $item, 'fd_product_origin', true ), (string) get_post_meta( $item, 'fd_product_fragile', true ) ), array( 'Recife', '1' ) );

	$wc_product = wc_get_product( $item );
	$wc_product->set_regular_price( '10' );
	$wc_product->save();
	$check( 'saving the product through WooCommerce keeps the fields', get_post_meta( $item, 'fd_product_origin', true ), 'Recife' );
}

echo "Menus\n";

$menu = (int) wp_create_nav_menu( 'FD ACF menu' );
$other_menu = (int) wp_create_nav_menu( 'FD ACF other menu' );
$menu_item = (int) wp_update_nav_menu_item( $menu, 0, array( 'menu-item-title' => 'FD ACF link', 'menu-item-url' => 'https://example.test/', 'menu-item-type' => 'custom', 'menu-item-status' => 'publish' ) );
$other_item = (int) wp_update_nav_menu_item( $other_menu, 0, array( 'menu-item-title' => 'FD ACF other link', 'menu-item-url' => 'https://example.test/', 'menu-item-type' => 'custom', 'menu-item-status' => 'publish' ) );

foreach ( $fixture['menu_groups']( $menu ) as $group ) {
	acf_add_local_field_group( $group );
}

$check( 'a menu has the groups located at it', wp_list_pluck( $call( 'GET', 'acf/form', array( 'object' => 'nav_menu', 'id' => $menu ) )->get_data()['groups'], 'key' ), array( 'group_fd_e2e_menu' ) );
$check( 'another menu has none', $call( 'GET', 'acf/form', array( 'object' => 'nav_menu', 'id' => $other_menu ) )->get_data()['groups'], array() );
$check( 'an item has the groups located at the items of its menu', wp_list_pluck( $call( 'GET', 'acf/form', array( 'object' => 'nav_menu_item', 'id' => $menu_item ) )->get_data()['groups'], 'key' ), array( 'group_fd_e2e_menu_item' ) );
$check( 'an item of another menu has none', $call( 'GET', 'acf/form', array( 'object' => 'nav_menu_item', 'id' => $other_item ) )->get_data()['groups'], array() );
$check( 'a post is not a menu item', $call( 'GET', 'acf/form', array( 'object' => 'nav_menu_item', 'id' => $lead ) )->get_status(), 404 );

$call( 'POST', 'acf/values', array( 'object' => 'nav_menu', 'id' => $menu, 'values' => array( 'field_fd_menu_note' => 'Main' ) ) );
$check( 'a menu stores its fields as term meta', get_term_meta( $menu, 'fd_menu_note', true ), 'Main' );

$check( "an item's required field is asked for", $call( 'POST', 'acf/values', array( 'object' => 'nav_menu_item', 'id' => $menu_item, 'values' => array( 'field_fd_item_badge' => '' ) ) )->get_status(), 422 );
$call( 'POST', 'acf/values', array( 'object' => 'nav_menu_item', 'id' => $menu_item, 'values' => array( 'field_fd_item_badge' => 'New', 'field_fd_item_highlight' => true ) ) );
$check( 'an item stores its fields as post meta', array( get_post_meta( $menu_item, 'fd_item_badge', true ), (string) get_post_meta( $menu_item, 'fd_item_highlight', true ) ), array( 'New', '1' ) );

wp_update_nav_menu_item( $menu, $menu_item, array( 'menu-item-title' => 'Renamed', 'menu-item-url' => 'https://example.test/', 'menu-item-type' => 'custom', 'menu-item-status' => 'publish' ) );
$check( 'updating the item through WordPress keeps the fields', get_post_meta( $menu_item, 'fd_item_badge', true ), 'New' );

echo "Permissions\n";

wp_set_current_user( $member );
$check( 'a subscriber reads the form of their own profile', $call( 'GET', 'acf/form', array( 'object' => 'user', 'id' => $member ) )->get_status(), 200 );
$check( 'but not the one of another user', $call( 'GET', 'acf/form', array( 'object' => 'user', 'id' => $editor ) )->get_status(), 403 );
$check( 'nor writes it', $call( 'POST', 'acf/values', array( 'object' => 'user', 'id' => $editor, 'values' => array( 'field_fd_nickname' => 'x' ) ) )->get_status(), 403 );
$check( 'nor the fields of a term', $call( 'POST', 'acf/values', array( 'object' => 'term', 'id' => $term_id, 'values' => array( 'field_fd_term_tagline' => 'x' ) ) )->get_status(), 403 );
wp_set_current_user( 1 );

echo "Columns\n";

// The hooks of the lists were registered when the first route was called (`rest_api_init`).
$user_columns = apply_filters( 'manage_users_columns', array( 'username' => 'Username' ) );
$user_cell = fn( $key, $id ) => apply_filters( 'manage_users_custom_column', '', $key, $id );

update_field( 'field_fd_nickname', 'Column <b>name</b>', 'user_' . $member );
update_field( 'field_fd_tags', array( 'music', 'film' ), 'user_' . $member );
update_field( 'field_fd_pin', '4321', 'user_' . $member );

$check( 'the fields marked as a column are columns of the users list, a password never', array_filter( $user_columns, fn( $key ) => 0 === strpos( $key, 'acf-' ), ARRAY_FILTER_USE_KEY ), array( 'acf-field_fd_nickname' => 'Badge name', 'acf-field_fd_tags' => 'Interests' ) );
$check( 'a text cell is escaped', $user_cell( 'acf-field_fd_nickname', $member ), 'Column &lt;b&gt;name&lt;/b&gt;' );
$check( 'choices read by their labels', $user_cell( 'acf-field_fd_tags', $member ), 'Music, Film' );
$check( 'a password has no cell', $user_cell( 'acf-field_fd_pin', $member ), '' );
$check( "another plugin's cell is left alone", apply_filters( 'manage_users_custom_column', 'theirs', 'their_column', $member ), 'theirs' );

$col_category = (int) wp_insert_term( 'FD ACF columns', 'category' )['term_id'];
$check( 'a taxonomy the group is on has the column', isset( apply_filters( 'manage_edit-category_columns', array() )['acf-field_fd_term_tagline'] ), true );
$check( 'another taxonomy has not', isset( apply_filters( 'manage_edit-post_tag_columns', array() )['acf-field_fd_term_tagline'] ), false );
update_field( 'field_fd_term_tagline', 'In a column', 'term_' . $col_category );
$check( "a term's cell", apply_filters( 'manage_category_custom_column', '', 'acf-field_fd_term_tagline', $col_category ), 'In a column' );

$post_columns = apply_filters( 'manage_post_posts_columns', array( 'title' => 'Title', 'date' => 'Date' ) );
$check( 'a group located by category has its column in the posts list, before the date', array_keys( $post_columns ), array( 'title', 'acf-field_fd_post_subtitle', 'date' ) );
$check( 'and not in the pages list', isset( apply_filters( 'manage_page_posts_columns', array() )['acf-field_fd_post_subtitle'] ), false );

$post_cell = function ( $id ) {
	ob_start();
	do_action( 'manage_post_posts_custom_column', 'acf-field_fd_post_subtitle', $id );

	return ob_get_clean();
};
$acf_category = get_term_by( 'slug', 'e2e-acf-category', 'category' );
$acf_category = $acf_category ? (int) $acf_category->term_id : (int) wp_insert_term( 'E2E ACF category', 'category', array( 'slug' => 'e2e-acf-category' ) )['term_id'];
$inside = (int) wp_insert_post( array( 'post_title' => 'FD ACF inside', 'post_status' => 'publish', 'post_category' => array( $acf_category ) ) );
$outside = (int) wp_insert_post( array( 'post_title' => 'FD ACF outside', 'post_status' => 'publish' ) );
update_field( 'field_fd_post_subtitle', 'Shown', $inside );
update_field( 'field_fd_post_subtitle', 'Hidden', $outside );
$check( 'a post in the category has the cell', $post_cell( $inside ), 'Shown' );
$check( 'a post the group is not located on has none, whatever is stored', $post_cell( $outside ), '' );

use MeuMouse\Flexify_Dashboard\Integrations\ACF\Columns;

$check( 'a switch reads as yes or no', Columns::cell( array( 'type' => 'true_false' ), 1 ), 'Yes' );
$check( 'an address is a link without its scheme', Columns::cell( array( 'type' => 'url' ), 'https://example.test/a' ), '<a href="https://example.test/a" target="_blank" rel="noopener noreferrer">example.test/a</a>' );
$check( 'a date is shown in the format of the field', Columns::cell( array( 'type' => 'date_picker', 'display_format' => 'd/m/Y' ), '20261205' ), '05/12/2026' );
$check( 'a long list names a few and counts the rest', Columns::cell( array( 'type' => 'checkbox', 'choices' => array() ), array( 'a', 'b', 'c', 'd', 'e' ) ), 'a, b, c and 2 more' );
$check( 'a user is read by name', Columns::cell( array( 'type' => 'user' ), $editor ), get_userdata( $editor )->display_name );
$check( 'nothing stored is an empty cell', Columns::cell( array( 'type' => 'text' ), '' ), '' );

echo "Whose callbacks\n";

$check( 'a hook nobody is on has no foreign callback', ACF::has_foreign_callbacks( 'acf_fd_test_hook' ), false );
add_action( 'acf_fd_test_hook', '__return_null' );
$check( 'another plugin on it is', ACF::has_foreign_callbacks( 'acf_fd_test_hook' ), true );

$wpdb->query( 'ROLLBACK' );

echo "\n{$pass} passed, {$fail} failed\n";
