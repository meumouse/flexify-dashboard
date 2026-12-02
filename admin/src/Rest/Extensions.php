<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use MeuMouse\Flexify_Dashboard\Distribution\Mds;

use Plugin_Upgrader;
use WP_Ajax_Upgrader_Skin;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

defined('ABSPATH') || exit;

/**
 * The MeuMouse.com extensions, read from the public catalog of MDS (`GET /v1/products`).
 *
 * The catalog is asked for only when the plugins screen opens its MeuMouse tab, never while a page
 * loads, and kept for six hours. The last copy that arrived is also kept apart, so a catalog that is
 * down for a moment still shows what it showed before, marked as such.
 *
 * Each item says whether it is installed on this site (a plugin folder with the product's slug) and
 * active. A free product with a public package can be installed from here; the package address comes
 * from the catalog this class fetched, never from the request.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class Extensions {

	/**
	 * REST namespace.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private const REST_NAMESPACE = 'flexify-dashboard/v1';

	/**
	 * Transient that holds the catalog for a while.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private const CACHE_KEY = 'flexify_dashboard_mds_catalog';

	/**
	 * Option that holds the last catalog that arrived, for when MDS does not answer.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private const LAST_GOOD_OPTION = 'flexify_dashboard_mds_catalog_last';

	/**
	 * How long a fetched catalog is kept.
	 *
	 * @since 2.1.0
	 * @var int
	 */
	private const CACHE_TTL = 6 * HOUR_IN_SECONDS;


	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'rest_api_init', array( __CLASS__, 'register_routes' ) );
	}


	/**
	 * Register REST routes.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public static function register_routes() {
		register_rest_route(
			self::REST_NAMESPACE,
			'/extensions',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'get_extensions' ),
				'permission_callback' => function( $request ) {
					return RestPermissionChecker::check_permissions( $request, 'activate_plugins' );
				},
				'args'                => array(
					'refresh' => array(
						'type'    => 'boolean',
						'default' => false,
					),
				),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/extensions/install/(?P<slug>[a-z0-9-]+)',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'install_extension' ),
				'permission_callback' => function( $request ) {
					return RestPermissionChecker::check_permissions( $request, 'install_plugins' );
				},
			)
		);
	}


	/**
	 * The catalog, with each item's state on this site.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response
	 */
	public static function get_extensions( WP_REST_Request $request ) {
		$catalog = self::catalog( (bool) $request->get_param( 'refresh' ) );
		$installed = self::installed_plugins();

		$items = array_map(
			function( $product ) use ( $installed ) {
				$plugin = $installed[ $product['slug'] ] ?? null;

				return array_merge(
					$product,
					array(
						'installed'         => null !== $plugin,
						'active'            => $plugin ? $plugin['active'] : false,
						'file'              => $plugin ? $plugin['file'] : '',
						'installed_version' => $plugin ? $plugin['version'] : '',
						// The package address stays on the server: what the screen needs is whether there is one.
						'installable'       => ! empty( $product['download_url'] ),
						'download_url'      => null,
					)
				);
			},
			$catalog['items']
		);

		return new WP_REST_Response(
			array(
				'items'      => array_values( $items ),
				'stale'      => $catalog['stale'],
				'fetched_at' => $catalog['fetched_at'],
			),
			200
		);
	}


	/**
	 * Install a free extension from the package the catalog lists for it.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function install_extension( WP_REST_Request $request ) {
		$slug = (string) $request->get_param( 'slug' );
		$catalog = self::catalog( false );
		$product = null;

		foreach ( $catalog['items'] as $item ) {
			if ( $item['slug'] === $slug ) {
				$product = $item;
				break;
			}
		}

		if ( ! $product ) {
			return new WP_Error( 'flexify_dashboard_extension_unknown', __( 'This extension is not in the MeuMouse.com catalog.', 'flexify-dashboard' ), array( 'status' => 404 ) );
		}

		if ( empty( $product['download_url'] ) ) {
			return new WP_Error( 'flexify_dashboard_extension_licensed', __( 'This extension needs a licence: get it on MeuMouse.com.', 'flexify-dashboard' ), array( 'status' => 403 ) );
		}

		if ( isset( self::installed_plugins()[ $slug ] ) ) {
			return new WP_Error( 'flexify_dashboard_extension_installed', __( 'This extension is already installed.', 'flexify-dashboard' ), array( 'status' => 409 ) );
		}

		require_once ABSPATH . 'wp-admin/includes/file.php';
		require_once ABSPATH . 'wp-admin/includes/misc.php';
		require_once ABSPATH . 'wp-admin/includes/plugin.php';
		require_once ABSPATH . 'wp-admin/includes/class-wp-upgrader.php';

		$skin = new WP_Ajax_Upgrader_Skin();
		$upgrader = new Plugin_Upgrader( $skin );
		$result = $upgrader->install( esc_url_raw( (string) $product['download_url'] ) );

		if ( is_wp_error( $result ) ) {
			return new WP_Error( $result->get_error_code(), $result->get_error_message(), array( 'status' => 500 ) );
		}

		if ( $skin->get_errors()->has_errors() ) {
			return new WP_Error( 'flexify_dashboard_extension_install', $skin->get_error_messages(), array( 'status' => 500 ) );
		}

		if ( ! $result ) {
			return new WP_Error( 'flexify_dashboard_extension_install', __( 'The extension could not be installed.', 'flexify-dashboard' ), array( 'status' => 500 ) );
		}

		return new WP_REST_Response(
			array(
				'slug' => $slug,
				'file' => (string) $upgrader->plugin_info(),
			),
			200
		);
	}


	/**
	 * The catalog: from the cache, from MDS, or the last copy that arrived when MDS does not answer.
	 *
	 * @since 2.1.0
	 * @param bool $refresh Ask MDS again even when the cache is fresh.
	 * @return array{items: array[], stale: bool, fetched_at: int}
	 */
	private static function catalog( $refresh ) {
		$cached = get_transient( self::CACHE_KEY );

		if ( ! $refresh && is_array( $cached ) && isset( $cached['items'] ) ) {
			return $cached;
		}

		$fetched = self::fetch();

		if ( is_array( $fetched ) ) {
			$catalog = array(
				'items'      => $fetched,
				'stale'      => false,
				'fetched_at' => time(),
			);

			set_transient( self::CACHE_KEY, $catalog, self::CACHE_TTL );
			update_option( self::LAST_GOOD_OPTION, $catalog, false );

			return $catalog;
		}

		$last = get_option( self::LAST_GOOD_OPTION );

		if ( is_array( $last ) && isset( $last['items'] ) ) {
			return array_merge( $last, array( 'stale' => true ) );
		}

		return array(
			'items'      => array(),
			'stale'      => true,
			'fetched_at' => 0,
		);
	}


	/**
	 * Ask MDS for its public products, keeping the plugins.
	 *
	 * @since 2.1.0
	 * @return array[]|null The products, or null when the catalog did not answer as expected.
	 */
	private static function fetch() {
		$config = Mds::config();
		$response = wp_safe_remote_get(
			untrailingslashit( $config['api_base_url'] ) . '/v1/products',
			array(
				'timeout' => 10,
				'headers' => array( 'Accept' => 'application/json' ),
			)
		);

		if ( is_wp_error( $response ) || 200 !== (int) wp_remote_retrieve_response_code( $response ) ) {
			return null;
		}

		$body = json_decode( (string) wp_remote_retrieve_body( $response ), true );
		$products = is_array( $body ) && isset( $body['data'] ) && is_array( $body['data'] ) ? $body['data'] : null;

		if ( null === $products ) {
			return null;
		}

		$plugins = array();

		foreach ( $products as $product ) {
			if ( ! is_array( $product ) || empty( $product['slug'] ) || 'plugin' !== ( $product['type'] ?? '' ) ) {
				continue;
			}

			$plugins[] = self::normalize( $product );
		}

		return $plugins;
	}


	/**
	 * One product as the screen reads it. The text, `category` and `purchase_url` are what the operator
	 * publishes under the product's `metadata.public` on MDS (`summary` there); until then they are empty.
	 *
	 * @since 2.1.0
	 * @param array $product A product of the catalog.
	 * @return array
	 */
	private static function normalize( array $product ) {
		$text = function( $key ) use ( $product ) {
			return isset( $product[ $key ] ) && is_scalar( $product[ $key ] ) ? sanitize_text_field( (string) $product[ $key ] ) : '';
		};

		$url = function( $key ) use ( $product ) {
			return isset( $product[ $key ] ) && is_string( $product[ $key ] ) ? esc_url_raw( $product[ $key ] ) : '';
		};

		return array(
			'slug'         => sanitize_key( (string) $product['slug'] ),
			'name'         => $text( 'name' ),
			'description'  => '' !== $text( 'summary' ) ? $text( 'summary' ) : $text( 'description' ),
			'category'     => $text( 'category' ),
			'distribution' => 'free' === $text( 'distribution' ) ? 'free' : 'licensed',
			'version'      => $text( 'version' ),
			'requires'     => $text( 'requires' ),
			'requires_php' => $text( 'requires_php' ),
			'homepage'     => $url( 'homepage' ),
			'purchase_url' => $url( 'purchase_url' ),
			'logo_url'     => $url( 'logo_url' ),
			'download_url' => $url( 'download_url' ),
		);
	}


	/**
	 * The plugins on this site, by folder: file, version and whether each is active.
	 *
	 * @since 2.1.0
	 * @return array<string, array{file: string, version: string, active: bool}>
	 */
	private static function installed_plugins() {
		if ( ! function_exists( 'get_plugins' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}

		$plugins = array();

		foreach ( get_plugins() as $file => $data ) {
			$folder = dirname( $file );

			if ( '.' === $folder ) {
				continue;
			}

			$plugins[ $folder ] = array(
				'file'    => $file,
				'version' => (string) ( $data['Version'] ?? '' ),
				'active'  => is_plugin_active( $file ),
			);
		}

		return $plugins;
	}
}
