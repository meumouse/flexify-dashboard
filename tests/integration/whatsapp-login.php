<?php
/**
 * Integration test of signing in with a WhatsApp code: `login/whatsapp/request-code`,
 * `login/whatsapp/verify-code` and `users/{id}/whatsapp`.
 *
 * Usage: wp eval-file wp-content/plugins/flexify-dashboard/tests/integration/whatsapp-login.php
 * Runs inside a database transaction that is rolled back at the end. Joinotify is replaced by a
 * stand-in when it is not installed, so no message leaves the site; with the real Joinotify active
 * the test stops, because it would send real codes.
 */

defined( 'ABSPATH' ) || exit;

use MeuMouse\Flexify_Dashboard\Options\Settings;
use MeuMouse\Flexify_Dashboard\Security\WhatsappLogin;
use MeuMouse\Joinotify\Otp_Login\Otp_Code;

if ( class_exists( Otp_Code::class ) && ! method_exists( Otp_Code::class, 'sent_code' ) ) {
	echo "Joinotify is active on this site: this test would send real codes. Run it where Joinotify is not installed.\n";
	exit( 1 );
}

require_once __DIR__ . '/stubs/joinotify-otp.php';

global $wpdb;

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

// The CLI has already printed: the cookies of a sign in could not be sent, and are not what is tested.
add_filter( 'send_auth_cookies', '__return_false' );

// The feature and who may use it, switched by the test without touching the stored option.
$flags = array( 'style_login' => true, 'enable_whatsapp_login' => true, 'whatsapp_login_allow_admins' => false );

add_filter(
	'option_flexify_dashboard_settings',
	function ( $settings ) use ( &$flags ) {
		return array_merge( is_array( $settings ) ? $settings : array(), $flags );
	},
	PHP_INT_MAX
);

$set = function ( $key, $value ) use ( &$flags ) {
	$flags[ $key ] = $value;
	Settings::clear_cache();
};

Settings::clear_cache();

$wpdb->query( 'START TRANSACTION' );

$pass = 0;
$fail = 0;
$check = function ( $label, $actual, $expected ) use ( &$pass, &$fail ) {
	$ok = $actual === $expected;
	$ok ? $pass++ : $fail++;
	echo ( $ok ? '  PASS ' : '  FAIL ' ) . $label . ' => ' . ( is_scalar( $actual ) ? var_export( $actual, true ) : wp_json_encode( $actual ) ) . "\n";
};

$post = function ( $route, $params ) {
	$request = new WP_REST_Request( 'POST', '/flexify-dashboard/v1/' . $route );
	$request->set_body_params( $params );

	return rest_do_request( $request );
};

/** Ask for a code as a visitor of the login screen. */
$ask = function ( $phone, $nonce = null ) use ( $post ) {
	wp_set_current_user( 0 );

	return $post( 'login/whatsapp/request-code', array( 'phone' => $phone, 'login_nonce' => $nonce ?? wp_create_nonce( 'flexify-dashboard-login' ) ) );
};

/** Sign in with a code as a visitor of the login screen. */
$sign_in = function ( $phone, $code ) use ( $post ) {
	wp_set_current_user( 0 );

	return $post( 'login/whatsapp/verify-code', array( 'phone' => $phone, 'code' => $code, 'redirect_to' => 'https://elsewhere.test/', 'login_nonce' => wp_create_nonce( 'flexify-dashboard-login' ) ) );
};

$user = function ( $login, $role, $phone = '', $meta = WhatsappLogin::META ) {
	$id = wp_insert_user( array( 'user_login' => $login, 'user_email' => $login . '@example.test', 'user_pass' => wp_generate_password(), 'role' => $role ) );

	if ( '' !== $phone ) {
		update_user_meta( $id, $meta, $phone );
	}

	return $id;
};

$editor = $user( 'fd_wa_editor', 'editor', '+5511960000001' );
$admin = $user( 'fd_wa_admin', 'administrator', '+5511960000002' );
$reader = $user( 'fd_wa_reader', 'subscriber', '+5511960000003' );
$twin_a = $user( 'fd_wa_twin_a', 'editor', '+5511960000004' );
$twin_b = $user( 'fd_wa_twin_b', 'editor', '+55 (11) 96000-0004', 'billing_phone' );
$refusal = 'This number cannot be used to sign in. Check it or sign in with your password.';

// Asking for a code.
$response = $ask( '+55 11 96000-0001' );
$check( 'an editor is sent a code, to a masked number', $response->get_status() . ':' . ( $response->get_data()['phone'] ?? '' ), '200:+5511•••••••01' );
$code = Otp_Code::sent_code( '+5511960000001' );
$check( 'the code has the length the screen was told', strlen( $code ) . ':' . ( $response->get_data()['code_length'] ?? 0 ), '6:6' );

$response = $ask( '+5511960000001' );
$check( 'a second code right away has to wait', $response->get_status() . ':' . ( ( $response->get_data()['data']['retry_after'] ?? 0 ) > 0 ? 'wait' : 'no wait' ), '429:wait' );

$check( 'a number nobody has is refused', $ask( '+5511960009999' )->get_data()['message'] ?? '', $refusal );
$check( 'an administrator is refused, in the same words', $ask( '+5511960000002' )->get_data()['message'] ?? '', $refusal );
$check( 'so is who cannot enter the admin', $ask( '+5511960000003' )->get_data()['message'] ?? '', $refusal );
$check( 'and a number two accounts share', $ask( '+5511960000004' )->get_data()['message'] ?? '', $refusal );
$check( 'what is not a number is said to be one', $ask( '123' )->get_status(), 422 );
$check( 'a request from outside the login screen is refused', $ask( '+5511960000001', 'not-a-nonce' )->get_status(), 403 );

// Signing in.
$response = $sign_in( '+5511960000001', '000000' === $code ? '111111' : '000000' );
$check( 'a wrong code is refused, under the code field', $response->get_status() . ':' . ( isset( $response->get_data()['data']['fields']['code'] ) ? 'code' : '' ), '422:code' );
$check( 'and signs nobody in', get_current_user_id(), 0 );

$response = $sign_in( '+5511960000001', $code );
$check( 'the right code signs the editor in', $response->get_status() . ':' . get_current_user_id(), '200:' . $editor );
$check( 'and sends them to the admin, not to where the request said', $response->get_data()['redirect_to'] ?? '', admin_url() );
$check( 'a code works once', $sign_in( '+5511960000001', $code )->get_status(), 422 );

// Administrators, when the site lets them.
$set( 'whatsapp_login_allow_admins', true );
$response = $ask( '+5511960000002' );
$check( 'an administrator is sent a code once the site allows it', $response->get_status(), 200 );
$response = $sign_in( '+5511960000002', Otp_Code::sent_code( '+5511960000002' ) );
$check( 'and signs in with it', $response->get_status() . ':' . get_current_user_id(), '200:' . $admin );
$set( 'whatsapp_login_allow_admins', false );

// When it cannot be offered.
add_filter( 'flexify_dashboard_test_otp_available', '__return_false' );
$check( 'the login screen is not told about it while Joinotify cannot send', WhatsappLogin::login_config(), null );
$check( 'and a code is not sent', $ask( '+5511960000004' )->get_status(), 503 );
remove_filter( 'flexify_dashboard_test_otp_available', '__return_false' );

$set( 'enable_whatsapp_login', false );
$check( 'nor while the site has it off', $ask( '+5511960000004' )->get_status(), 503 );
$set( 'enable_whatsapp_login', true );

// The number in the profile.
$number = function ( $user_id, $value = null ) use ( $post ) {
	if ( null === $value ) {
		return rest_do_request( new WP_REST_Request( 'GET', "/flexify-dashboard/v1/users/{$user_id}/whatsapp" ) );
	}

	return $post( "users/{$user_id}/whatsapp", array( 'number' => $value ) );
};

wp_set_current_user( $editor );
$check( 'a user reads their own number', $number( $editor )->get_data()['number'] ?? '', '+5511960000001' );
$check( 'and changes it', $number( $editor, '+55 (11) 96000-0007' )->get_data()['number'] ?? '', '+5511960000007' );
$check( 'but not to a number another account has', $number( $editor, '+5511960000002' )->get_status(), 422 );
$check( 'nor to something that is not a number', $number( $editor, '12' )->get_status(), 422 );
$check( 'nor someone else\'s', $number( $reader, '+5511960000008' )->get_status(), 403 );
$check( 'an empty number removes it', $number( $editor, '' )->get_data()['number'] ?? 'x', '' );
$check( 'and the old one no longer signs in', $ask( '+5511960000007' )->get_status(), 422 );

wp_set_current_user( $admin );
$state = $number( $admin )->get_data();
$check( 'an administrator is told their account keeps its password', array( $state['enabled'] ?? null, $state['allowed'] ?? null ), array( true, false ) );

wp_set_current_user( 0 );
$check( 'a visitor is refused', $number( $editor )->get_status(), 401 );

$wpdb->query( 'ROLLBACK' );
wp_cache_flush();

echo "Result: {$pass} passed, {$fail} failed\n";

if ( $fail ) {
	exit( 1 );
}
