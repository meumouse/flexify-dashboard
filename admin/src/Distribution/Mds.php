<?php

namespace MeuMouse\Flexify_Dashboard\Distribution;

use Exception;
use MeuMouse\MDS\SDK\Integration;
use MeuMouse\MDS\SDK\SDK;

defined('ABSPATH') || exit;

/**
 * Licence and updates of Flexify Dashboard through the Modular Distribution Service (MDS).
 *
 * The remote work belongs to the MDS SDK (`meumouse/mds-php-sdk`): it signs and verifies every
 * answer, caches releases, injects them into the core update transients, keeps the licence heartbeat
 * and offers rollbacks. This class loads it, registers the product and gives the rest of the plugin
 * one door to it (`integration()`). The SDK's own screens and notices stay off: the licence lives in
 * the plugin's settings, drawn by the Vue app over `Rest\LicenseManager`.
 *
 * `bootstrap()` runs while the plugin file loads, because several MeuMouse plugins bundle the SDK and
 * it elects the newest copy on `plugins_loaded` at priority -100; the product is registered on
 * `mds_sdk_loaded`, after that election, never earlier.
 *
 * The host and keys are the public ones every MeuMouse plugin ships (the same as Parcelas
 * Customizadas); a site can point elsewhere by defining the constants in wp-config.php.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Distribution
 * @author MeuMouse.com
 */
class Mds {

	/**
	 * Product slug on MDS.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	public const SLUG = 'flexify-dashboard';

	/**
	 * Path of the SDK loader, relative to the plugin directory.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private const LOADER = 'admin/vendor/meumouse/mds-php-sdk/mds-sdk.php';

	/**
	 * Option that records the removal of the state left by the 2.0 licence client and updater.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private const MIGRATION_OPTION = 'flexify_dashboard_mds_migration';

	/**
	 * Main plugin file, as given to `bootstrap()`.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private static $plugin_file = '';


	/**
	 * Load the SDK and hook the product registration.
	 *
	 * @since 2.1.0
	 * @param string $plugin_file Absolute path of flexify-dashboard.php.
	 * @return void
	 */
	public static function bootstrap( $plugin_file ) {
		if ( '' !== self::$plugin_file ) {
			return;
		}

		self::$plugin_file = $plugin_file;

		self::define_defaults();

		$loader = plugin_dir_path( $plugin_file ) . self::LOADER;

		if ( ! is_readable( $loader ) ) {
			return;
		}

		require_once $loader;

		add_action( 'mds_sdk_loaded', array( __CLASS__, 'register_product' ) );
		add_action( 'admin_init', array( __CLASS__, 'remove_legacy_state' ) );

		// The SDK's scheduled events go with the plugin.
		register_deactivation_hook( $plugin_file, array( __CLASS__, 'shutdown' ) );
	}


	/**
	 * The public host and keys, unless wp-config.php set others first.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	private static function define_defaults() {
		$defaults = array(
			'FLEXIFY_DASHBOARD_MDS_API_URL'    => 'https://cloud.meumouse.com',
			'FLEXIFY_DASHBOARD_MDS_API_KEY'    => 'mds_705f6259ed3b0884bc331a92b39838112ad97f22af0543e31063123f345e8831',
			'FLEXIFY_DASHBOARD_MDS_PUBLIC_KEY' => 'fLpjcbSx1ccEDAYjf0BheQDhn9W+iBYaJAxT+eQ0Mac=',
		);

		foreach ( $defaults as $name => $value ) {
			if ( ! defined( $name ) ) {
				define( $name, $value );
			}
		}
	}


	/**
	 * Register the product on the elected SDK copy.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public static function register_product() {
		if ( ! class_exists( SDK::class ) ) {
			return;
		}

		$config = self::config();

		// Inert until the credentials are in place.
		if ( '' === $config['api_key'] || '' === $config['public_key'] ) {
			return;
		}

		// Every answer is verified with Ed25519; without sodium the SDK cannot trust any of them.
		if ( ! function_exists( 'sodium_crypto_sign_verify_detached' ) ) {
			add_action( 'admin_notices', array( __CLASS__, 'missing_sodium_notice' ) );

			return;
		}

		try {
			SDK::register(
				array(
					'product_slug'     => self::SLUG,
					'type'             => 'plugin',
					'file'             => plugin_basename( self::$plugin_file ),
					'current_version'  => defined( 'FLEXIFY_DASHBOARD_VERSION' ) ? FLEXIFY_DASHBOARD_VERSION : '2.0.0',
					'api_base_url'     => $config['api_base_url'],
					'api_key'          => $config['api_key'],
					'public_key'       => $config['public_key'],
					'item_name'        => 'Flexify Dashboard',
					'text_domain'      => 'flexify-dashboard',
					'mode'             => 'full',
					'update_check_ttl' => $config['update_check_ttl'],
					// The licence screen, its menu entry and the notices are the plugin's own.
					'features'         => array(
						'admin_menu'           => false,
						'admin_license_panel'  => false,
						'admin_rollback_panel' => false,
						'notices'              => false,
					),
				)
			);
		} catch ( Exception $e ) {
			error_log( 'Flexify Dashboard: the MDS SDK refused the product: ' . $e->getMessage() ); // phpcs:ignore WordPress.PHP.DevelopmentFunctions -- a boot failure has nowhere else to go.
		}
	}


	/**
	 * The MDS product configuration.
	 *
	 * @since 2.1.0
	 * @return array{api_base_url: string, api_key: string, public_key: string, update_check_ttl: int}
	 */
	public static function config() {
		$defaults = array(
			'api_base_url'     => (string) FLEXIFY_DASHBOARD_MDS_API_URL,
			'api_key'          => (string) FLEXIFY_DASHBOARD_MDS_API_KEY,
			'public_key'       => (string) FLEXIFY_DASHBOARD_MDS_PUBLIC_KEY,
			'update_check_ttl' => DAY_IN_SECONDS,
		);

		/**
		 * The MDS product configuration of Flexify Dashboard.
		 *
		 * @since 2.1.0
		 * @param array $defaults Host, API key, public key and update check interval.
		 */
		$config = apply_filters( 'flexify_dashboard/mds/config', $defaults );

		return is_array( $config ) ? array_merge( $defaults, $config ) : $defaults;
	}


	/**
	 * The registered integration, or null while MDS is not running (no SDK, no keys, no sodium).
	 *
	 * @since 2.1.0
	 * @return Integration|null
	 */
	public static function integration() {
		if ( ! class_exists( SDK::class ) ) {
			return null;
		}

		$integration = SDK::get( self::SLUG );

		return $integration instanceof Integration ? $integration : null;
	}


	/**
	 * Remove the events the SDK scheduled.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public static function shutdown() {
		$integration = self::integration();

		if ( $integration ) {
			$integration->shutdown();
		}
	}


	/**
	 * Forget what the 2.0 licence client and updater stored. The licence key itself stays in the
	 * settings: it came from the previous licence server, so the licence screen offers it to be
	 * activated on MDS rather than activating it behind the user's back.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public static function remove_legacy_state() {
		if ( 'yes' === get_option( self::MIGRATION_OPTION ) ) {
			return;
		}

		foreach ( array( 'flexify_dashboard_license_response_object', 'flexify_dashboard_license_status' ) as $option ) {
			delete_option( $option );
		}

		$transients = array(
			'flexify_dashboard_api_request_cache',
			'flexify_dashboard_api_response_cache',
			'flexify_dashboard_license_status_cached',
			'flexify_dashboard_check_updates',
			'flexify_dashboard_remote_data',
		);

		foreach ( $transients as $transient ) {
			delete_transient( $transient );
		}

		update_option( self::MIGRATION_OPTION, 'yes', false );
	}


	/**
	 * Notice shown when PHP lacks the sodium extension.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public static function missing_sodium_notice() {
		if ( ! current_user_can( 'update_plugins' ) ) {
			return;
		}

		printf(
			'<div class="notice notice-warning"><p>%s</p></div>',
			esc_html__( 'Flexify Dashboard cannot check its licence or updates: the PHP sodium extension is not available on this server. Ask your host to enable it.', 'flexify-dashboard' )
		);
	}
}
