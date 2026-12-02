<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use Core_Upgrader;
use Language_Pack_Upgrader;
use WP_Ajax_Upgrader_Skin;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

defined('ABSPATH') || exit;

/**
 * Class Updates
 *
 * What Dashboard → Updates knows and does: the updates waiting for WordPress itself, plugins, themes
 * and translations, checking again, and running the ones that have no route of their own — the
 * translations and WordPress. A plugin is updated through `plugin/update`, a theme through
 * `themes/{theme}/update`.
 *
 * Updating WordPress replaces the files the site runs on. It is only done here when WordPress can
 * write them directly; a site that asks for FTP credentials is sent to the native screen, which is
 * the one that can ask for them.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class Updates {

	/**
	 * REST namespace.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private const REST_NAMESPACE = 'flexify-dashboard/v1';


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
	 * Register the routes.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_routes() {
		$route = function ( $path, $method, $callback, $capability, $args = array() ) {
			register_rest_route(
				self::REST_NAMESPACE,
				$path,
				array(
					'methods'             => $method,
					'callback'            => array( $this, $callback ),
					'permission_callback' => function () use ( $capability ) {
						return $this->allowed( $capability );
					},
					'args'                => $args,
				)
			);
		};

		// Whoever may update anything may see what there is to update; each list is filtered inside.
		$route( '/updates', 'GET', 'get_updates', 'read_updates' );
		$route( '/updates/check', 'POST', 'check', 'read_updates' );
		$route( '/updates/translations', 'POST', 'update_translations', 'update_languages' );
		$route( '/updates/core', 'POST', 'update_core', 'update_core' );
		$route(
			'/updates/core/auto',
			'POST',
			'set_core_auto_update',
			'update_core',
			array( 'major' => array( 'type' => 'boolean', 'required' => true ) )
		);
	}


	/**
	 * Check a capability. `read_updates` stands for "may update at least one kind of thing".
	 *
	 * @since 2.1.0
	 * @param string $capability Capability.
	 * @return true|WP_Error
	 */
	private function allowed( $capability ) {
		$can = 'read_updates' === $capability
			? current_user_can( 'update_core' ) || current_user_can( 'update_plugins' ) || current_user_can( 'update_themes' ) || current_user_can( 'update_languages' )
			: current_user_can( $capability );

		if ( $can ) {
			return true;
		}

		return new WP_Error( 'rest_forbidden', __( 'You are not allowed to update this site.', 'flexify-dashboard' ), array( 'status' => rest_authorization_required_code() ) );
	}


	/**
	 * Load the update functions of wp-admin: none of them is loaded for a REST request.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	private static function load_admin() {
		require_once ABSPATH . 'wp-admin/includes/file.php';
		require_once ABSPATH . 'wp-admin/includes/misc.php';
		require_once ABSPATH . 'wp-admin/includes/plugin.php';
		require_once ABSPATH . 'wp-admin/includes/theme.php';
		require_once ABSPATH . 'wp-admin/includes/update.php';
		require_once ABSPATH . 'wp-admin/includes/class-wp-upgrader.php';
	}


	/**
	 * Whether WordPress can write its own files without asking for FTP credentials.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	private static function writes_directly() {
		self::load_admin();

		return 'direct' === get_filesystem_method( array(), ABSPATH );
	}


	/**
	 * What is waiting to be updated.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response
	 */
	public function get_updates() {
		self::load_admin();

		$core = null;

		if ( current_user_can( 'update_core' ) ) {
			$latest = null;

			foreach ( (array) get_core_updates() as $update ) {
				if ( 'upgrade' === ( $update->response ?? '' ) ) {
					$latest = $update;
					break;
				}
			}

			$core = array(
				'current'    => wp_get_wp_version(),
				'latest'     => $latest ? (string) $latest->current : '',
				'locale'     => $latest ? (string) $latest->locale : '',
				// Only minor and security releases install by themselves unless this is on.
				'auto_major' => 'enabled' === get_site_option( 'auto_update_core_major', 'unset' ),
				// A constant in wp-config.php decides instead of the option.
				'auto_fixed' => defined( 'WP_AUTO_UPDATE_CORE' ) || defined( 'AUTOMATIC_UPDATER_DISABLED' ),
			);
		}

		$plugins = array();

		if ( current_user_can( 'update_plugins' ) ) {
			foreach ( (array) get_plugin_updates() as $file => $plugin ) {
				$plugins[] = array(
					'file'        => (string) $file,
					// The `plugin/update` route takes the folder (or the file without `.php`), not the file.
					'slug'        => false !== strpos( (string) $file, '/' ) ? dirname( (string) $file ) : basename( (string) $file, '.php' ),
					'name'        => wp_strip_all_tags( (string) $plugin->Name ),
					'version'     => (string) $plugin->Version,
					'new_version' => (string) ( $plugin->update->new_version ?? '' ),
					// Extensions sold elsewhere announce an update they cannot deliver without a licence.
					'has_package' => ! empty( $plugin->update->package ),
				);
			}
		}

		$themes = array();

		if ( current_user_can( 'update_themes' ) ) {
			foreach ( (array) get_theme_updates() as $stylesheet => $theme ) {
				$themes[] = array(
					'stylesheet'  => (string) $stylesheet,
					'name'        => (string) $theme->display( 'Name', false ),
					'version'     => (string) $theme->get( 'Version' ),
					'new_version' => (string) ( $theme->update['new_version'] ?? '' ),
					'has_package' => ! empty( $theme->update['package'] ),
				);
			}
		}

		$checked = get_site_transient( 'update_core' );

		return rest_ensure_response(
			array(
				'core'         => $core,
				'plugins'      => $plugins,
				'themes'       => $themes,
				'translations' => current_user_can( 'update_languages' ) ? count( (array) wp_get_translation_updates() ) : 0,
				'last_checked' => ! empty( $checked->last_checked ) ? gmdate( 'Y-m-d\TH:i:s', (int) $checked->last_checked ) : '',
				'direct'       => self::writes_directly(),
				'can'          => array(
					'core'         => current_user_can( 'update_core' ),
					'plugins'      => current_user_can( 'update_plugins' ),
					'themes'       => current_user_can( 'update_themes' ),
					'translations' => current_user_can( 'update_languages' ),
				),
			)
		);
	}


	/**
	 * Ask WordPress.org again, and answer what is waiting now.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response
	 */
	public function check() {
		self::load_admin();

		wp_version_check( array(), true );
		wp_update_plugins();
		wp_update_themes();

		return $this->get_updates();
	}


	/**
	 * Install every translation that has a newer version.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response|WP_Error
	 */
	public function update_translations() {
		$ready = $this->ready_to_write();

		if ( is_wp_error( $ready ) ) {
			return $ready;
		}

		$skin = new WP_Ajax_Upgrader_Skin();
		$upgrader = new Language_Pack_Upgrader( $skin );

		ob_start();
		$result = $upgrader->bulk_upgrade();
		ob_end_clean();

		$failure = $this->failure( $result, $skin );

		return $failure ? $failure : $this->get_updates();
	}


	/**
	 * Update WordPress to the version WordPress.org offers.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response|WP_Error
	 */
	public function update_core() {
		$ready = $this->ready_to_write();

		if ( is_wp_error( $ready ) ) {
			return $ready;
		}

		$update = null;

		foreach ( (array) get_core_updates() as $candidate ) {
			if ( 'upgrade' === ( $candidate->response ?? '' ) ) {
				// The object core itself would act on, found the way the native screen finds it.
				$update = find_core_update( $candidate->current, $candidate->locale );
				break;
			}
		}

		if ( ! $update ) {
			return new WP_Error( 'rest_core_up_to_date', __( 'WordPress is already on the latest version.', 'flexify-dashboard' ), array( 'status' => 409 ) );
		}

		$skin = new WP_Ajax_Upgrader_Skin();
		$upgrader = new Core_Upgrader( $skin );

		ob_start();
		$result = $upgrader->upgrade( $update );
		ob_end_clean();

		$failure = $this->failure( $result, $skin );

		if ( $failure ) {
			return $failure;
		}

		// The code answering now is the old version; what is true after this is for the next request.
		return rest_ensure_response(
			array(
				'updated' => true,
				'version' => is_string( $result ) ? $result : (string) $update->current,
			)
		);
	}


	/**
	 * Let WordPress install major releases by itself, or only minor and security ones.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response
	 */
	public function set_core_auto_update( WP_REST_Request $request ) {
		update_site_option( 'auto_update_core_major', $request['major'] ? 'enabled' : 'disabled' );

		return $this->get_updates();
	}


	/**
	 * Refuse up front when WordPress would have to ask for FTP credentials, which a REST request
	 * cannot do; otherwise get the file system ready.
	 *
	 * @since 2.1.0
	 * @return true|WP_Error
	 */
	private function ready_to_write() {
		if ( ! self::writes_directly() ) {
			return new WP_Error( 'rest_filesystem_credentials', __( 'This site asks for FTP credentials to change files. Do this on the classic screen.', 'flexify-dashboard' ), array( 'status' => 409 ) );
		}

		WP_Filesystem();

		return true;
	}


	/**
	 * What went wrong in a run of the upgrader, if anything.
	 *
	 * @since 2.1.0
	 * @param mixed                 $result What the upgrader returned.
	 * @param WP_Ajax_Upgrader_Skin $skin The skin that collected its errors.
	 * @return WP_Error|null
	 */
	private function failure( $result, WP_Ajax_Upgrader_Skin $skin ) {
		if ( is_wp_error( $result ) ) {
			return new WP_Error( $result->get_error_code(), wp_strip_all_tags( $result->get_error_message() ), array( 'status' => 500 ) );
		}

		$errors = $skin->get_errors();

		if ( $errors->has_errors() ) {
			return new WP_Error( $errors->get_error_code(), wp_strip_all_tags( $errors->get_error_message() ), array( 'status' => 500 ) );
		}

		if ( false === $result ) {
			return new WP_Error( 'rest_update_failed', __( 'WordPress could not finish the update.', 'flexify-dashboard' ), array( 'status' => 500 ) );
		}

		return null;
	}
}
