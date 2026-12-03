<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use WP_Error;
use WP_REST_Response;

defined('ABSPATH') || exit;

/**
 * Class Connectors
 *
 * Reads the connectors WordPress knows (Settings → Connectors, since 7.0): the external services
 * plugins registered, the AI providers among them, and how each one stands — plugin installed or
 * not, credentials stored or not, and where they come from.
 *
 * Only a read. The writes already have routes in core, and the screen uses them as the native one
 * does: a key is saved through `wp/v2/settings`, which checks an AI provider's key against the
 * provider before keeping it and never answers a secret unmasked; the provider's plugin is installed
 * and activated through the plugin routes. A route of ours that took the key would be a second place
 * to get that wrong.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class Connectors {

	/**
	 * REST namespace.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private const REST_NAMESPACE = 'flexify-dashboard/v1';

	/**
	 * The filter core fills the native screen's data through.
	 *
	 * Asked instead of rebuilt: it says whether a provider answers with the stored key and which of
	 * the three sources a credential came from, by rules that are core's to change.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private const CORE_DATA_FILTER = 'script_module_data_options-connectors-wp-admin';

	/**
	 * The plugin that turns the AI providers into features (featured images, alt text, excerpts).
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private const AI_PLUGIN = 'ai/ai.php';


	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
	}


	/**
	 * Register the route.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_routes() {
		register_rest_route(
			self::REST_NAMESPACE,
			'/connectors',
			array(
				'methods'             => 'GET',
				'callback'            => array( $this, 'get_connectors' ),
				'permission_callback' => array( $this, 'permissions_check' ),
			)
		);
	}


	/**
	 * Whether this WordPress has connectors: the registry and the AI client arrived with 7.0.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	public static function is_available() {
		return function_exists( 'wp_get_connectors' ) && class_exists( '\WordPress\AiClient\AiClient' );
	}


	/**
	 * The capability the native screen asks for.
	 *
	 * @since 2.1.0
	 * @return true|WP_Error
	 */
	public function permissions_check() {
		if ( current_user_can( 'manage_options' ) ) {
			return true;
		}

		return new WP_Error( 'rest_forbidden', __( 'You are not allowed to manage connectors on this site.', 'flexify-dashboard' ), array( 'status' => rest_authorization_required_code() ) );
	}


	/**
	 * Answer the connectors.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_connectors() {
		if ( ! self::is_available() ) {
			return new WP_Error( 'connectors_unavailable', __( 'This version of WordPress has no connectors.', 'flexify-dashboard' ), array( 'status' => 501 ) );
		}

		return rest_ensure_response( self::get_data() );
	}


	/**
	 * The connectors and what the current user may do about them.
	 *
	 * @since 2.1.0
	 * @return array {
	 *     @type array[] $connectors See {@see self::prepare_connector()}.
	 *     @type bool    $file_mods Whether the site lets plugins be installed from the admin.
	 *     @type array   $can `install` and `activate` plugins.
	 *     @type array   $ai_plugin `installed`, `active`, and `url` of its settings when active.
	 *     @type string  $directory_url Where more connectors are looked for.
	 * }
	 */
	public static function get_data() {
		if ( ! function_exists( 'validate_plugin' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}

		$core = self::is_available() ? (array) apply_filters( self::CORE_DATA_FILTER, array() ) : array();
		$file_mods = empty( $core['isFileModDisabled'] );
		$connectors = array();

		foreach ( (array) ( $core['connectors'] ?? array() ) as $id => $connector ) {
			// As the native screen: Akismet is registered by core itself, so it is only a connector
			// of this site once someone installed it.
			if ( 'akismet' === $id && empty( $connector['plugin']['isInstalled'] ) ) {
				continue;
			}

			$connectors[] = self::prepare_connector( (string) $id, (array) $connector );
		}

		$ai_active = is_plugin_active( self::AI_PLUGIN );

		return array(
			'connectors'    => $connectors,
			'file_mods'     => $file_mods,
			'can'           => array(
				'install'  => $file_mods && current_user_can( 'install_plugins' ),
				'activate' => current_user_can( 'activate_plugins' ),
			),
			'ai_plugin'     => array(
				'installed' => $ai_active || 0 === validate_plugin( self::AI_PLUGIN ),
				'active'    => $ai_active,
				'url'       => $ai_active ? admin_url( 'options-general.php?page=ai-wp-admin' ) : '',
			),
			'directory_url' => current_user_can( 'install_plugins' ) ? admin_url( 'plugin-install.php?s=connector&tab=search&type=tag' ) : '',
		);
	}


	/**
	 * A connector with only what the screen draws. No secret leaves here: a stored key goes out as
	 * its last four characters, a stored password not at all.
	 *
	 * @since 2.1.0
	 * @param string $id Connector id.
	 * @param array  $connector Connector as core describes it to its own screen.
	 * @return array {
	 *     @type string     $id
	 *     @type string     $name
	 *     @type string     $description
	 *     @type string     $logo_url
	 *     @type string     $type e.g. `ai_provider`.
	 *     @type string     $method `api_key`, `application_password` or `none`.
	 *     @type string     $setting Name of the setting the credentials are saved under, or ''.
	 *     @type string     $credentials_url Where the credentials are obtained, or ''.
	 *     @type string     $source `env`, `constant`, `database` or `none`.
	 *     @type bool       $connected
	 *     @type string     $hint What identifies the stored credentials: the masked key or the user name.
	 *     @type array|null $plugin `file`, `slug`, `installed` and `active`, when a plugin provides it.
	 * }
	 */
	private static function prepare_connector( $id, array $connector ) {
		$auth = (array) ( $connector['authentication'] ?? array() );
		$method = in_array( $auth['method'] ?? '', array( 'api_key', 'application_password' ), true ) ? $auth['method'] : 'none';
		$setting = 'none' === $method ? '' : (string) ( $auth['settingName'] ?? '' );
		$source = in_array( $auth['keySource'] ?? '', array( 'env', 'constant', 'database' ), true ) ? $auth['keySource'] : 'none';
		$plugin = null;

		if ( ! empty( $connector['plugin']['file'] ) ) {
			$file = (string) $connector['plugin']['file'];

			$plugin = array(
				'file'      => $file,
				'slug'      => false === strpos( $file, '/' ) ? preg_replace( '/\.php$/', '', $file ) : dirname( $file ),
				'installed' => ! empty( $connector['plugin']['isInstalled'] ),
				'active'    => ! empty( $connector['plugin']['isActivated'] ),
			);
		}

		return array(
			'id'              => $id,
			'name'            => wp_strip_all_tags( (string) ( $connector['name'] ?? $id ) ),
			'description'     => wp_strip_all_tags( (string) ( $connector['description'] ?? '' ) ),
			'logo_url'        => esc_url_raw( (string) ( $connector['logoUrl'] ?? '' ) ),
			'type'            => (string) ( $connector['type'] ?? '' ),
			'method'          => $method,
			'setting'         => $setting,
			'credentials_url' => esc_url_raw( (string) ( $auth['credentialsUrl'] ?? '' ) ),
			'source'          => $source,
			'connected'       => ! empty( $auth['isConnected'] ),
			'hint'            => 'database' === $source ? self::get_hint( $method, $setting ) : '',
			'plugin'          => $plugin,
		);
	}


	/**
	 * What tells stored credentials apart without giving them away.
	 *
	 * @since 2.1.0
	 * @param string $method Authentication method.
	 * @param string $setting Name of the setting.
	 * @return string
	 */
	private static function get_hint( $method, $setting ) {
		if ( '' === $setting ) {
			return '';
		}

		$stored = get_option( $setting );

		if ( 'application_password' === $method ) {
			return is_array( $stored ) && is_string( $stored['username'] ?? null ) ? $stored['username'] : '';
		}

		if ( ! is_string( $stored ) || strlen( $stored ) <= 8 ) {
			// Too short to show a part of without showing most of it.
			return '';
		}

		return str_repeat( '•', 12 ) . substr( $stored, -4 );
	}
}
