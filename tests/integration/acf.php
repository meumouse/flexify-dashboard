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

echo "Permissions\n";

wp_set_current_user( $member );
$check( 'a subscriber reads the form of their own profile', $call( 'GET', 'acf/form', array( 'object' => 'user', 'id' => $member ) )->get_status(), 200 );
$check( 'but not the one of another user', $call( 'GET', 'acf/form', array( 'object' => 'user', 'id' => $editor ) )->get_status(), 403 );
$check( 'nor writes it', $call( 'POST', 'acf/values', array( 'object' => 'user', 'id' => $editor, 'values' => array( 'field_fd_nickname' => 'x' ) ) )->get_status(), 403 );
$check( 'nor the fields of a term', $call( 'POST', 'acf/values', array( 'object' => 'term', 'id' => $term_id, 'values' => array( 'field_fd_term_tagline' => 'x' ) ) )->get_status(), 403 );
wp_set_current_user( 1 );

echo "Whose callbacks\n";

$check( 'a hook nobody is on has no foreign callback', ACF::has_foreign_callbacks( 'acf_fd_test_hook' ), false );
add_action( 'acf_fd_test_hook', '__return_null' );
$check( 'another plugin on it is', ACF::has_foreign_callbacks( 'acf_fd_test_hook' ), true );

$wpdb->query( 'ROLLBACK' );

echo "\n{$pass} passed, {$fail} failed\n";
