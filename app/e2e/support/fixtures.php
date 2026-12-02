<?php

/**
 * Fixtures of the end-to-end tests, run through WP-CLI by e2e/support/wp.ts:
 *
 *   wp eval-file app/e2e/support/fixtures.php setup
 *   wp eval-file app/e2e/support/fixtures.php woo on|off
 *   wp eval-file app/e2e/support/fixtures.php teardown
 *
 * `setup` backs up every `flexify_dashboard*` option and the WooCommerce activation state, both
 * restored by `teardown`, and creates an administrator whose login cookies it prints: the tests
 * never type a password and never touch a real account. Each command prints one JSON line, the
 * last line starting with `{`, which is what wp.ts reads.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Tests
 */

defined( 'ABSPATH' ) || exit;

require_once ABSPATH . 'wp-admin/includes/user.php';
require_once ABSPATH . 'wp-admin/includes/plugin.php';

const FLEXIFY_DASHBOARD_E2E_LOGIN   = 'fd_e2e_admin';
const FLEXIFY_DASHBOARD_E2E_BACKUP  = 'flexify_e2e_backup';
const FLEXIFY_DASHBOARD_E2E_WOO     = 'woocommerce/woocommerce.php';

/**
 * Print the answer of a command.
 *
 * @param array $data Data.
 * @return void
 */
function flexify_dashboard_e2e_out( array $data ): void {
	echo "\n" . wp_json_encode( $data ) . "\n";
}

/**
 * Names of the plugin options, which the tests may change and teardown puts back.
 *
 * @return string[]
 */
function flexify_dashboard_e2e_option_names(): array {
	global $wpdb;

	// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- test fixture, one read.
	return $wpdb->get_col( $wpdb->prepare( "SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s", $wpdb->esc_like( 'flexify_dashboard' ) . '%' ) );
}

/**
 * Delete the test administrator left by a previous run, sessions included.
 *
 * @return void
 */
function flexify_dashboard_e2e_delete_user(): void {
	$user = get_user_by( 'login', FLEXIFY_DASHBOARD_E2E_LOGIN );

	if ( $user ) {
		WP_Session_Tokens::get_instance( $user->ID )->destroy_all();
		wp_delete_user( $user->ID );
	}
}

/**
 * Turn WooCommerce on or off. The suite runs once with it and once without it, because the panel
 * must work for a site that has no store.
 *
 * @param bool $on Whether WooCommerce should be active.
 * @return bool Whether it is active afterwards.
 */
function flexify_dashboard_e2e_woo( bool $on ): bool {
	if ( $on && ! is_plugin_active( FLEXIFY_DASHBOARD_E2E_WOO ) ) {
		activate_plugin( FLEXIFY_DASHBOARD_E2E_WOO, '', false, true );
	}

	if ( ! $on && is_plugin_active( FLEXIFY_DASHBOARD_E2E_WOO ) ) {
		deactivate_plugins( FLEXIFY_DASHBOARD_E2E_WOO, true );
	}

	return is_plugin_active( FLEXIFY_DASHBOARD_E2E_WOO );
}

/**
 * Login cookies for a user, as the browser would hold them after signing in.
 *
 * The auth cookie is scoped to `/` instead of `/wp-admin`: the browser then also sends it to
 * admin-ajax and the REST API, which is what a signed-in session does anyway.
 *
 * @param int $user_id User.
 * @return array[]
 */
function flexify_dashboard_e2e_cookies( int $user_id ): array {
	$expiration = time() + DAY_IN_SECONDS;
	$token      = WP_Session_Tokens::get_instance( $user_id )->create( $expiration );
	$secure     = 'https' === wp_parse_url( home_url(), PHP_URL_SCHEME );
	$auth_name  = $secure ? SECURE_AUTH_COOKIE : AUTH_COOKIE;
	$scheme     = $secure ? 'secure_auth' : 'auth';

	return array(
		array(
			'name'    => $auth_name,
			'value'   => wp_generate_auth_cookie( $user_id, $expiration, $scheme, $token ),
			'path'    => '/',
			'expires' => $expiration,
		),
		array(
			'name'    => LOGGED_IN_COOKIE,
			'value'   => wp_generate_auth_cookie( $user_id, $expiration, 'logged_in', $token ),
			'path'    => '/',
			'expires' => $expiration,
		),
	);
}

/**
 * Install or remove a must-use plugin that registers declarative dashboard widgets, the way a sibling
 * plugin would: one that reads the plugin's own server-health route, and one tied to a plugin that is
 * not active, which the registry must leave out.
 *
 * @param bool $on Whether the widgets should be registered.
 * @return bool Whether the must-use plugin is in place afterwards.
 */
function flexify_dashboard_e2e_widgets( bool $on ): bool {
	$file = trailingslashit( WPMU_PLUGIN_DIR ) . 'flexify-dashboard-e2e-widgets.php';

	if ( ! $on ) {
		if ( file_exists( $file ) ) {
			wp_delete_file( $file );
		}

		return false;
	}

	wp_mkdir_p( WPMU_PLUGIN_DIR );

	$code = <<<'PHP'
<?php
// Written by the Flexify Dashboard end-to-end tests and removed by their teardown.
add_filter( 'flexify_dashboard/widgets', function ( array $widgets ) {
	$widgets[] = array(
		'id'         => 'e2e-server-facts',
		'title'      => 'E2E server facts',
		'category'   => 'overview',
		'width'      => 4,
		'capability' => 'manage_options',
		'source'     => array( 'namespace' => 'flexify-dashboard/v1', 'route' => 'server-health' ),
		'renderer'   => 'facts',
		'fields'     => array( 'items' => array( array( 'label' => 'PHP version', 'path' => 'php.version' ), array( 'label' => 'Plugin updates', 'path' => 'plugins.updates_available', 'format' => 'number' ) ) ),
		'link'       => array( 'label' => 'Site Health', 'url' => admin_url( 'site-health.php' ) ),
	);
	$widgets[] = array(
		'id'       => 'e2e-inactive-plugin',
		'title'    => 'E2E inactive plugin',
		'plugin'   => 'not-installed/not-installed.php',
		'source'   => array( 'namespace' => 'wp/v2', 'route' => 'posts' ),
		'renderer' => 'list',
		'fields'   => array( 'items' => '', 'title' => 'title.rendered' ),
	);

	return $widgets;
} );
PHP;

	file_put_contents( $file, $code ); // phpcs:ignore WordPress.WP.AlternativeFunctions -- test fixture.

	return file_exists( $file );
}

$flexify_dashboard_e2e_command = $args[0] ?? '';

switch ( $flexify_dashboard_e2e_command ) {
	case 'setup':
		// A run that crashed before teardown left its backup behind: restore it first, so the
		// backup taken now is of the site's real state and not of the previous run's test values.
		if ( false === get_option( FLEXIFY_DASHBOARD_E2E_BACKUP ) ) {
			$backup = array(
				'woo'     => is_plugin_active( FLEXIFY_DASHBOARD_E2E_WOO ),
				'options' => array(),
			);

			foreach ( flexify_dashboard_e2e_option_names() as $name ) {
				$backup['options'][ $name ] = get_option( $name );
			}

			add_option( FLEXIFY_DASHBOARD_E2E_BACKUP, $backup, '', false );
		}

		flexify_dashboard_e2e_delete_user();

		$user_id = wp_insert_user(
			array(
				'user_login'   => FLEXIFY_DASHBOARD_E2E_LOGIN,
				'user_pass'    => wp_generate_password( 32 ),
				'user_email'   => FLEXIFY_DASHBOARD_E2E_LOGIN . '@example.test',
				'display_name' => 'E2E Admin',
				'first_name'   => 'E2E',
				'role'         => 'administrator',
			)
		);

		if ( is_wp_error( $user_id ) ) {
			WP_CLI::error( $user_id->get_error_message() );
		}

		flexify_dashboard_e2e_out(
			array(
				'home'    => home_url( '/' ),
				'admin'   => admin_url(),
				'user'    => array( 'id' => $user_id, 'login' => FLEXIFY_DASHBOARD_E2E_LOGIN ),
				'cookies' => flexify_dashboard_e2e_cookies( $user_id ),
				'woo'     => is_plugin_active( FLEXIFY_DASHBOARD_E2E_WOO ),
			)
		);
		break;

	case 'woo':
		flexify_dashboard_e2e_out( array( 'woo' => flexify_dashboard_e2e_woo( 'on' === ( $args[1] ?? '' ) ) ) );
		break;

	case 'widgets':
		flexify_dashboard_e2e_out( array( 'widgets' => flexify_dashboard_e2e_widgets( 'on' === ( $args[1] ?? '' ) ) ) );
		break;

	case 'teardown':
		flexify_dashboard_e2e_widgets( false );

		$backup = get_option( FLEXIFY_DASHBOARD_E2E_BACKUP );

		if ( is_array( $backup ) ) {
			$saved = (array) ( $backup['options'] ?? array() );

			foreach ( flexify_dashboard_e2e_option_names() as $name ) {
				if ( ! array_key_exists( $name, $saved ) ) {
					delete_option( $name );
				}
			}

			foreach ( $saved as $name => $value ) {
				update_option( $name, $value );
			}

			flexify_dashboard_e2e_woo( (bool) ( $backup['woo'] ?? true ) );
			delete_option( FLEXIFY_DASHBOARD_E2E_BACKUP );
		}

		flexify_dashboard_e2e_delete_user();
		flexify_dashboard_e2e_out( array( 'ok' => true ) );
		break;

	default:
		WP_CLI::error( "Unknown command \"{$flexify_dashboard_e2e_command}\". Use setup, woo on|off or teardown." );
}
