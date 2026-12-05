<?php
/**
 * End-to-end fixtures of the SEO plugins integration, run through WP-CLI:
 *
 *   wp eval-file wp-content/plugins/flexify-dashboard/app/e2e/support/seo.php <command> [args]
 *
 * Commands:
 *   plugin <rank-math|yoast|aioseo>   make that one the site's only active SEO plugin, remembering
 *                                     which ones were active
 *   plugin off                        put the SEO plugins back as they were
 *   check                             print which plugin the integration talks to (a process of its
 *                                     own: a plugin switched on by `plugin` only loads in the next one)
 *   stored <post|term> <id>           print what the plugin stores for an object, in the panel's shape
 *
 * The specs do not install the plugins: one that is not on the site answers `installed: false` and
 * its specs skip. Every command prints one JSON line.
 */

use MeuMouse\Flexify_Dashboard\Integrations\SEO\Providers;

defined( 'ABSPATH' ) || exit;

require_once ABSPATH . 'wp-admin/includes/plugin.php';

const FLEXIFY_DASHBOARD_E2E_SEO_BACKUP = 'flexify_e2e_seo_backup';

const FLEXIFY_DASHBOARD_E2E_SEO_PLUGINS = array(
	'rank-math' => 'seo-by-rank-math/rank-math.php',
	'yoast'     => 'wordpress-seo/wp-seo.php',
	'aioseo'    => 'all-in-one-seo-pack/all_in_one_seo_pack.php',
);

/**
 * Print the answer as the last line, where the test helper looks for it.
 *
 * @param array $data Answer.
 */
function flexify_dashboard_e2e_seo_out( array $data ): void {
	echo "\n" . wp_json_encode( $data ) . "\n";
}

/**
 * Path of the must-use plugin that lets the SEO plugins start on a site nobody set them up on.
 *
 * @return string
 */
function flexify_dashboard_e2e_seo_mu_plugin(): string {
	return trailingslashit( WPMU_PLUGIN_DIR ) . 'flexify-dashboard-e2e-seo.php';
}

/**
 * Switch the SEO plugins so that only the given ones are active.
 *
 * Silently: an activation hook would send the next admin page to the plugin's setup wizard.
 *
 * @param string[] $active Main files to leave active.
 */
function flexify_dashboard_e2e_seo_switch( array $active ): void {
	foreach ( FLEXIFY_DASHBOARD_E2E_SEO_PLUGINS as $file ) {
		$wanted = in_array( $file, $active, true );

		if ( $wanted && ! is_plugin_active( $file ) ) {
			activate_plugin( $file, '', false, true );
		}

		if ( ! $wanted && is_plugin_active( $file ) ) {
			deactivate_plugins( $file, true );
		}
	}
}

/**
 * The object a command is about.
 *
 * @param string $object `post` or `term`.
 * @param int    $id Id.
 * @return WP_Post|WP_Term|null
 */
function flexify_dashboard_e2e_seo_subject( string $object, int $id ) {
	$subject = 'term' === $object ? get_term( $id ) : get_post( $id );

	return $subject instanceof WP_Post || $subject instanceof WP_Term ? $subject : null;
}

$args = isset( $args ) && is_array( $args ) ? $args : array();

switch ( $args[0] ?? '' ) {
	case 'plugin':
		$wanted = (string) ( $args[1] ?? 'off' );
		$backup = get_option( FLEXIFY_DASHBOARD_E2E_SEO_BACKUP, null );

		if ( 'off' === $wanted ) {
			if ( is_array( $backup ) ) {
				flexify_dashboard_e2e_seo_switch( $backup );
				delete_option( FLEXIFY_DASHBOARD_E2E_SEO_BACKUP );
			}

			if ( file_exists( flexify_dashboard_e2e_seo_mu_plugin() ) ) {
				unlink( flexify_dashboard_e2e_seo_mu_plugin() ); // phpcs:ignore WordPress.WP.AlternativeFunctions.unlink_unlink -- test fixture.
			}

			flexify_dashboard_e2e_seo_out( array( 'ok' => true ) );
			break;
		}

		$file = FLEXIFY_DASHBOARD_E2E_SEO_PLUGINS[ $wanted ] ?? '';

		if ( ! $file || ! file_exists( WP_PLUGIN_DIR . '/' . $file ) ) {
			flexify_dashboard_e2e_seo_out( array( 'installed' => false ) );
			break;
		}

		// Remembered once: a run that died before `plugin off` must not record its own state as the site's.
		if ( ! is_array( $backup ) ) {
			update_option( FLEXIFY_DASHBOARD_E2E_SEO_BACKUP, array_values( array_filter( FLEXIFY_DASHBOARD_E2E_SEO_PLUGINS, 'is_plugin_active' ) ), false );
		}

		// Rank Math does nothing until its owner connects an account or skips that step. The constant
		// is its own way of skipping, and leaves no option behind on the site.
		wp_mkdir_p( WPMU_PLUGIN_DIR );
		file_put_contents( flexify_dashboard_e2e_seo_mu_plugin(), "<?php\n// Written by the end-to-end tests of Flexify Dashboard; removed by `seo.php plugin off`.\ndefined( 'RANK_MATH_REGISTRATION_SKIP' ) || define( 'RANK_MATH_REGISTRATION_SKIP', true );\n" ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- test fixture.

		flexify_dashboard_e2e_seo_switch( array( $file ) );
		flexify_dashboard_e2e_seo_out( array( 'installed' => true, 'active' => is_plugin_active( $file ) ) );
		break;

	case 'check':
		$provider = Providers::active();

		flexify_dashboard_e2e_seo_out( array( 'running' => Providers::running(), 'provider' => $provider ? $provider->id() : '' ) );
		break;

	case 'stored':
		$provider = Providers::active();
		$subject  = flexify_dashboard_e2e_seo_subject( (string) ( $args[1] ?? '' ), absint( $args[2] ?? 0 ) );

		flexify_dashboard_e2e_seo_out( array( 'values' => $provider && $subject ? $provider->read( (string) $args[1], $subject ) : null ) );
		break;
}
