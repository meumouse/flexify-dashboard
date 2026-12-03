<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use Theme_Upgrader;
use WP_Ajax_Upgrader_Skin;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_Theme;

defined('ABSPATH') || exit;

/**
 * Class ThemeManager
 *
 * The themes of the site: what is installed, activating, deleting, updating, automatic updates, and
 * installing from WordPress.org or from a ZIP.
 *
 * `wp/v2/themes` only reads, and does not say which themes have an update waiting or are broken;
 * every write WordPress does for a theme happens in wp-admin screens. These routes do the same
 * operations with the same functions, each behind the capability its native screen asks for.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class ThemeManager {

	/**
	 * REST namespace.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private const REST_NAMESPACE = 'flexify-dashboard/v1';

	/**
	 * A theme's folder name: what WordPress calls its stylesheet.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private const SLUG = '[A-Za-z0-9._-]+';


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
		$theme = array(
			'theme' => array(
				'type'     => 'string',
				'required' => true,
			),
		);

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

		$route( '/themes', 'GET', 'list_themes', 'switch_themes' );
		$route( '/themes/install', 'POST', 'install_from_zip', 'install_themes' );
		$route(
			'/themes/repository',
			'GET',
			'search_repository',
			'install_themes',
			array(
				'search' => array( 'type' => 'string', 'default' => '' ),
				'page'   => array( 'type' => 'integer', 'default' => 1, 'minimum' => 1 ),
			)
		);
		$route( '/themes/repository/(?P<theme>' . self::SLUG . ')/install', 'POST', 'install_from_repository', 'install_themes', $theme );
		$route( '/themes/(?P<theme>' . self::SLUG . ')/activate', 'POST', 'activate', 'switch_themes', $theme );
		$route( '/themes/(?P<theme>' . self::SLUG . ')/update', 'POST', 'update', 'update_themes', $theme );
		$route(
			'/themes/(?P<theme>' . self::SLUG . ')/auto-update',
			'POST',
			'set_auto_update',
			'update_themes',
			$theme + array( 'enabled' => array( 'type' => 'boolean', 'required' => true ) )
		);
		$route( '/themes/(?P<theme>' . self::SLUG . ')', 'DELETE', 'delete', 'delete_themes', $theme );
	}


	/**
	 * Check a capability.
	 *
	 * @since 2.1.0
	 * @param string $capability Capability.
	 * @return true|WP_Error
	 */
	private function allowed( $capability ) {
		if ( current_user_can( $capability ) ) {
			return true;
		}

		return new WP_Error( 'rest_forbidden', __( 'You are not allowed to manage themes.', 'flexify-dashboard' ), array( 'status' => rest_authorization_required_code() ) );
	}


	/**
	 * Load what the theme functions of wp-admin need: none of it is loaded for a REST request.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	private static function load_admin() {
		require_once ABSPATH . 'wp-admin/includes/file.php';
		require_once ABSPATH . 'wp-admin/includes/misc.php';
		require_once ABSPATH . 'wp-admin/includes/theme.php';
		require_once ABSPATH . 'wp-admin/includes/update.php';
		require_once ABSPATH . 'wp-admin/includes/class-wp-upgrader.php';
	}


	/**
	 * Whether WordPress can write to the themes folder without asking for FTP credentials.
	 *
	 * A REST request has no way to ask for them, so installing, updating and deleting are refused
	 * up front, with the native screen as the way out, instead of failing halfway.
	 *
	 * @since 2.1.0
	 * @return true|WP_Error
	 */
	private static function can_write() {
		self::load_admin();

		if ( 'direct' !== get_filesystem_method( array(), get_theme_root() ) ) {
			return new WP_Error( 'rest_filesystem_credentials', __( 'This site asks for FTP credentials to change files. Do this on the classic screen.', 'flexify-dashboard' ), array( 'status' => 409 ) );
		}

		WP_Filesystem();

		return true;
	}


	/**
	 * The theme of a request.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_Theme|WP_Error
	 */
	private function theme( WP_REST_Request $request ) {
		/*
		 * Looked up among the installed themes, never built from the name: `WP_Theme::exists()` is
		 * true for any folder that exists, so `wp_get_theme( '..' )` would "be" wp-content — and
		 * deleting that theme would delete it.
		 */
		$installed = wp_get_themes( array( 'errors' => null ) );
		$theme = $installed[ (string) $request['theme'] ] ?? null;

		if ( ! $theme ) {
			return new WP_Error( 'rest_theme_invalid', __( 'This theme is not installed.', 'flexify-dashboard' ), array( 'status' => 404 ) );
		}

		return $theme;
	}


	/**
	 * The installed themes: the active one first, then by name; broken ones included, with the reason.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response
	 */
	public function list_themes() {
		self::load_admin();

		$updates = get_site_transient( 'update_themes' );
		$auto = (array) get_site_option( 'auto_update_themes', array() );
		$active = get_stylesheet();
		$parent = get_template();
		$themes = array();

		foreach ( wp_get_themes( array( 'errors' => null ) ) as $stylesheet => $theme ) {
			$stylesheet = (string) $stylesheet;
			$errors = $theme->errors();
			$update = isset( $updates->response[ $stylesheet ] ) ? (array) $updates->response[ $stylesheet ] : null;

			$themes[] = array(
				'stylesheet'    => $stylesheet,
				'name'          => (string) $theme->display( 'Name', false ),
				'version'       => (string) $theme->get( 'Version' ),
				'author'        => wp_strip_all_tags( (string) $theme->display( 'Author', false ) ),
				'description'   => wp_strip_all_tags( (string) $theme->display( 'Description', false ) ),
				'screenshot'    => (string) $theme->get_screenshot(),
				'tags'          => array_values( (array) $theme->get( 'Tags' ) ),
				'active'        => $stylesheet === $active,
				// The parent of the active theme is in use too, and cannot be deleted.
				'in_use'        => $stylesheet === $active || $stylesheet === $parent,
				'parent'        => $theme->parent() ? (string) $theme->parent()->display( 'Name', false ) : '',
				'block_theme'   => $theme->is_block_theme(),
				'update'        => $update ? array( 'version' => (string) ( $update['new_version'] ?? '' ), 'url' => (string) ( $update['url'] ?? '' ) ) : null,
				'auto_update'   => in_array( $stylesheet, $auto, true ),
				'error'         => is_wp_error( $errors ) ? wp_strip_all_tags( $errors->get_error_message() ) : '',
				'customize_url' => $stylesheet === $active && current_user_can( 'edit_theme_options' )
					? ( $theme->is_block_theme() ? admin_url( 'site-editor.php' ) : admin_url( 'customize.php' ) )
					: '',
			);
		}

		usort(
			$themes,
			function ( $a, $b ) {
				return array( ! $a['active'], '' !== $a['error'], strtolower( $a['name'] ) ) <=> array( ! $b['active'], '' !== $b['error'], strtolower( $b['name'] ) );
			}
		);

		return rest_ensure_response(
			array(
				'themes' => $themes,
				'can'    => array(
					'install' => current_user_can( 'install_themes' ) && ! is_multisite(),
					'delete'  => current_user_can( 'delete_themes' ) && ! is_multisite(),
					'update'  => current_user_can( 'update_themes' ),
				),
			)
		);
	}


	/**
	 * Make a theme the site's theme.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function activate( WP_REST_Request $request ) {
		$theme = $this->theme( $request );

		if ( is_wp_error( $theme ) ) {
			return $theme;
		}

		if ( is_wp_error( $theme->errors() ) ) {
			return new WP_Error( 'rest_theme_broken', wp_strip_all_tags( $theme->errors()->get_error_message() ), array( 'status' => 409 ) );
		}

		if ( ! $theme->is_allowed() ) {
			return new WP_Error( 'rest_theme_not_allowed', __( 'This theme is not allowed on this site.', 'flexify-dashboard' ), array( 'status' => 403 ) );
		}

		switch_theme( $theme->get_stylesheet() );

		return $this->list_themes();
	}


	/**
	 * Delete a theme that is not in use.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function delete( WP_REST_Request $request ) {
		$theme = $this->theme( $request );

		if ( is_wp_error( $theme ) ) {
			return $theme;
		}

		if ( in_array( $theme->get_stylesheet(), array( get_stylesheet(), get_template() ), true ) ) {
			return new WP_Error( 'rest_theme_in_use', __( 'The active theme, and the parent it depends on, cannot be deleted.', 'flexify-dashboard' ), array( 'status' => 409 ) );
		}

		$writable = self::can_write();

		if ( is_wp_error( $writable ) ) {
			return $writable;
		}

		$deleted = delete_theme( $theme->get_stylesheet() );

		if ( is_wp_error( $deleted ) ) {
			return new WP_Error( $deleted->get_error_code(), wp_strip_all_tags( $deleted->get_error_message() ), array( 'status' => 500 ) );
		}

		if ( ! $deleted ) {
			return new WP_Error( 'rest_theme_not_deleted', __( 'The theme could not be deleted.', 'flexify-dashboard' ), array( 'status' => 500 ) );
		}

		/*
		 * `delete_theme()` removes the folder but leaves the list of theme folders WordPress keeps
		 * for the request, filled when the theme was looked up above. Without this the answer
		 * still lists the theme that has just gone, as a folder with nothing in it.
		 */
		wp_clean_themes_cache();

		return $this->list_themes();
	}


	/**
	 * Update a theme to the version WordPress.org offers.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function update( WP_REST_Request $request ) {
		$theme = $this->theme( $request );

		if ( is_wp_error( $theme ) ) {
			return $theme;
		}

		$writable = self::can_write();

		if ( is_wp_error( $writable ) ) {
			return $writable;
		}

		wp_update_themes();

		$updates = get_site_transient( 'update_themes' );

		if ( ! isset( $updates->response[ $theme->get_stylesheet() ] ) ) {
			return new WP_Error( 'rest_theme_up_to_date', __( 'There is no update for this theme.', 'flexify-dashboard' ), array( 'status' => 409 ) );
		}

		$failure = $this->run( 'upgrade', $theme->get_stylesheet() );

		return is_wp_error( $failure ) ? $failure : $this->list_themes();
	}


	/**
	 * Turn the automatic updates of a theme on or off.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function set_auto_update( WP_REST_Request $request ) {
		$theme = $this->theme( $request );

		if ( is_wp_error( $theme ) ) {
			return $theme;
		}

		self::load_admin();

		if ( ! wp_is_auto_update_enabled_for_type( 'theme' ) ) {
			return new WP_Error( 'rest_auto_update_off', __( 'Automatic updates of themes are turned off on this site.', 'flexify-dashboard' ), array( 'status' => 409 ) );
		}

		$auto = array_diff( (array) get_site_option( 'auto_update_themes', array() ), array( $theme->get_stylesheet() ) );

		if ( $request['enabled'] ) {
			$auto[] = $theme->get_stylesheet();
		}

		update_site_option( 'auto_update_themes', array_values( array_unique( $auto ) ) );

		return $this->list_themes();
	}


	/**
	 * Themes of WordPress.org: the featured ones, or the ones a search finds.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function search_repository( WP_REST_Request $request ) {
		self::load_admin();

		$search = sanitize_text_field( (string) $request['search'] );
		$query = array(
			'page'     => (int) $request['page'],
			'per_page' => 24,
			'fields'   => array( 'description' => true, 'screenshot_url' => true, 'rating' => true, 'active_installs' => true, 'preview_url' => true ),
		);

		$result = themes_api( 'query_themes', $query + ( '' !== $search ? array( 'search' => $search ) : array( 'browse' => 'popular' ) ) );

		if ( is_wp_error( $result ) ) {
			return new WP_Error( 'rest_repository_unreachable', wp_strip_all_tags( $result->get_error_message() ), array( 'status' => 502 ) );
		}

		$installed = wp_get_themes();
		$themes = array();

		foreach ( (array) $result->themes as $theme ) {
			$theme = (array) $theme;
			$author = $theme['author'] ?? '';

			$themes[] = array(
				'slug'        => (string) $theme['slug'],
				'name'        => (string) $theme['name'],
				'version'     => (string) ( $theme['version'] ?? '' ),
				'author'      => wp_strip_all_tags( is_array( $author ) || is_object( $author ) ? (string) ( ( (array) $author )['display_name'] ?? '' ) : (string) $author ),
				'description' => wp_trim_words( wp_strip_all_tags( (string) ( $theme['description'] ?? '' ) ), 40 ),
				'screenshot'  => (string) ( $theme['screenshot_url'] ?? '' ),
				'rating'      => (int) ( $theme['rating'] ?? 0 ),
				'installs'    => (int) ( $theme['active_installs'] ?? 0 ),
				'preview_url' => (string) ( $theme['preview_url'] ?? '' ),
				'installed'   => isset( $installed[ $theme['slug'] ] ),
			);
		}

		$response = rest_ensure_response( $themes );
		$info = (array) ( $result->info ?? array() );

		$response->header( 'X-WP-Total', (int) ( $info['results'] ?? count( $themes ) ) );
		$response->header( 'X-WP-TotalPages', max( 1, (int) ( $info['pages'] ?? 1 ) ) );

		return $response;
	}


	/**
	 * Install a theme of WordPress.org.
	 *
	 * The package address is the one WordPress.org answers for the slug, never one that came with
	 * the request.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function install_from_repository( WP_REST_Request $request ) {
		$writable = self::can_write();

		if ( is_wp_error( $writable ) ) {
			return $writable;
		}

		$slug = sanitize_key( (string) $request['theme'] );

		if ( array_key_exists( $slug, wp_get_themes( array( 'errors' => null ) ) ) ) {
			return new WP_Error( 'rest_theme_installed', __( 'This theme is already installed.', 'flexify-dashboard' ), array( 'status' => 409 ) );
		}

		$info = themes_api( 'theme_information', array( 'slug' => $slug, 'fields' => array( 'sections' => false, 'tags' => false ) ) );

		if ( is_wp_error( $info ) || empty( $info->download_link ) ) {
			return new WP_Error( 'rest_theme_unknown', __( 'WordPress.org does not have this theme.', 'flexify-dashboard' ), array( 'status' => 404 ) );
		}

		$failure = $this->run( 'install', (string) $info->download_link );

		return is_wp_error( $failure ) ? $failure : $this->list_themes();
	}


	/**
	 * Install a theme from a ZIP the user picked (field `theme_zip`).
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function install_from_zip( WP_REST_Request $request ) {
		$files = $request->get_file_params();
		$file = $files['theme_zip'] ?? null;

		if ( ! is_array( $file ) || empty( $file['tmp_name'] ) || ! is_uploaded_file( $file['tmp_name'] ) ) {
			return new WP_Error( 'rest_theme_no_file', __( 'No file was sent.', 'flexify-dashboard' ), array( 'status' => 400 ) );
		}

		$type = wp_check_filetype( (string) $file['name'], array( 'zip' => 'application/zip' ) );

		if ( 'application/zip' !== $type['type'] ) {
			return new WP_Error( 'rest_theme_not_zip', __( 'A theme is installed from a ZIP file.', 'flexify-dashboard' ), array( 'status' => 400 ) );
		}

		$writable = self::can_write();

		if ( is_wp_error( $writable ) ) {
			return $writable;
		}

		$failure = $this->run( 'install', (string) $file['tmp_name'] );

		return is_wp_error( $failure ) ? $failure : $this->list_themes();
	}


	/**
	 * Run an install or an upgrade through WordPress's own upgrader, and say what went wrong.
	 *
	 * @since 2.1.0
	 * @param string $operation `install` or `upgrade`.
	 * @param string $target Package (a path or an address) to install, or stylesheet to upgrade.
	 * @return null|WP_Error Null when it worked.
	 */
	private function run( $operation, $target ) {
		// Core's own skin for running the upgrader outside a page: it collects errors instead of printing them.
		$skin = new WP_Ajax_Upgrader_Skin();
		$upgrader = new Theme_Upgrader( $skin );

		// The upgrader echoes its progress; a REST answer must be JSON and nothing else.
		ob_start();
		$result = $upgrader->$operation( $target );
		ob_end_clean();

		if ( is_wp_error( $result ) ) {
			return new WP_Error( $result->get_error_code(), wp_strip_all_tags( $result->get_error_message() ), array( 'status' => 500 ) );
		}

		$errors = $skin->get_errors();

		if ( $errors->has_errors() ) {
			return new WP_Error( $errors->get_error_code(), wp_strip_all_tags( $errors->get_error_message() ), array( 'status' => 500 ) );
		}

		if ( ! $result ) {
			return new WP_Error( 'rest_theme_operation_failed', __( 'WordPress could not finish the operation.', 'flexify-dashboard' ), array( 'status' => 500 ) );
		}

		wp_clean_themes_cache();

		return null;
	}
}
