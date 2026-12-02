<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

defined('ABSPATH') || exit;

/**
 * Class FileEditor
 *
 * The files of a theme or a plugin: listing them, reading one and writing one back — what
 * Appearance → Theme File Editor and Plugins → Plugin File Editor do.
 *
 * Writing goes through `wp_edit_theme_plugin_file()`, the function of the native editors: for a PHP
 * file it loads the site once with the new content and puts the old one back if that ends in a
 * fatal error. The capabilities are core's (`edit_themes`, `edit_plugins`), which nobody has while
 * `DISALLOW_FILE_EDIT` is set — with the constant, every route here answers 403.
 *
 * Only files the native editors would list can be read or written: the path asked for is matched
 * against that list, never joined to a folder as it came.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class FileEditor {

	/**
	 * REST namespace.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private const REST_NAMESPACE = 'flexify-dashboard/v1';

	/**
	 * Files larger than this are not opened: the native editor is no place for them either.
	 *
	 * @since 2.1.0
	 * @var int
	 */
	private const MAX_BYTES = 1048576;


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
		$args = array(
			'type'   => array(
				'type'              => 'string',
				'required'          => true,
				'enum'              => array( 'theme', 'plugin' ),
				'validate_callback' => 'rest_validate_request_arg',
			),
			// A theme's folder, or a plugin's main file (`akismet/akismet.php`).
			'target' => array(
				'type'     => 'string',
				'required' => true,
			),
			'file'   => array(
				'type'    => 'string',
				'default' => '',
			),
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/files/(?P<type>[a-z]+)',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( $this, 'read' ),
					'permission_callback' => array( $this, 'permissions_check' ),
					'args'                => $args,
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( $this, 'write' ),
					'permission_callback' => array( $this, 'permissions_check' ),
					'args'                => $args + array(
						'content' => array(
							'type'     => 'string',
							'required' => true,
						),
					),
				),
			)
		);
	}


	/**
	 * Core's own capability for editing the files of a theme or of a plugin.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error
	 */
	public function permissions_check( WP_REST_Request $request ) {
		if ( current_user_can( 'theme' === $request['type'] ? 'edit_themes' : 'edit_plugins' ) ) {
			return true;
		}

		return new WP_Error( 'rest_forbidden', __( 'You are not allowed to edit files on this site.', 'flexify-dashboard' ), array( 'status' => rest_authorization_required_code() ) );
	}


	/**
	 * The files that can be edited, and the folder they are in.
	 *
	 * @since 2.1.0
	 * @param string $type `theme` or `plugin`.
	 * @param string $target Theme folder, or plugin main file.
	 * @return array|WP_Error { @type string $root Absolute folder, with a trailing slash. @type string[] $files Paths relative to it. }
	 */
	private function editable_files( $type, $target ) {
		require_once ABSPATH . 'wp-admin/includes/file.php';
		require_once ABSPATH . 'wp-admin/includes/plugin.php';

		if ( 'theme' === $type ) {
			/*
			 * Looked up among the installed themes, never built from the name: `WP_Theme::exists()` is
			 * true for any folder that exists, so `wp_get_theme( '../..' )` would "be" WordPress's own
			 * folder, and its files — wp-config.php included — the files of a theme.
			 */
			$installed = wp_get_themes( array( 'errors' => null ) );
			$theme = $installed[ $target ] ?? null;

			if ( ! $theme ) {
				return new WP_Error( 'rest_file_target_invalid', __( 'This theme is not installed.', 'flexify-dashboard' ), array( 'status' => 404 ) );
			}

			$files = array_keys( (array) $theme->get_files( wp_get_theme_file_editable_extensions( $theme ), -1 ) );

			return array(
				'root'  => trailingslashit( $theme->get_stylesheet_directory() ),
				'files' => $files,
			);
		}

		if ( ! array_key_exists( $target, get_plugins() ) ) {
			return new WP_Error( 'rest_file_target_invalid', __( 'This plugin is not installed.', 'flexify-dashboard' ), array( 'status' => 404 ) );
		}

		$extensions = wp_get_plugin_file_editable_extensions( $target );
		$files = array();

		// Paths come relative to the plugins folder, as core's editor names them.
		foreach ( get_plugin_files( $target ) as $file ) {
			if ( in_array( strtolower( pathinfo( $file, PATHINFO_EXTENSION ) ), $extensions, true ) ) {
				$files[] = $file;
			}
		}

		return array(
			'root'  => trailingslashit( WP_PLUGIN_DIR ),
			'files' => $files,
		);
	}


	/**
	 * The list of files of a target, and the content of one when `file` names it.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function read( WP_REST_Request $request ) {
		$editable = $this->editable_files( (string) $request['type'], (string) $request['target'] );

		if ( is_wp_error( $editable ) ) {
			return $editable;
		}

		sort( $editable['files'] );

		$answer = array(
			'files' => $editable['files'],
		);

		$file = (string) $request['file'];

		if ( '' === $file ) {
			return rest_ensure_response( $answer );
		}

		// Matched against the list, so `../wp-config.php` is simply not a file of this target.
		if ( ! in_array( $file, $editable['files'], true ) ) {
			return new WP_Error( 'rest_file_invalid', __( 'This file cannot be edited.', 'flexify-dashboard' ), array( 'status' => 404 ) );
		}

		$path = $editable['root'] . $file;

		if ( filesize( $path ) > self::MAX_BYTES ) {
			return new WP_Error( 'rest_file_too_large', __( 'This file is too large to edit here.', 'flexify-dashboard' ), array( 'status' => 413 ) );
		}

		return rest_ensure_response(
			$answer + array(
				'file'     => $file,
				'content'  => (string) file_get_contents( $path ), // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- a local file, already matched against the editable list.
				'writable' => wp_is_writable( $path ),
			)
		);
	}


	/**
	 * Write a file back.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function write( WP_REST_Request $request ) {
		$type = (string) $request['type'];
		$target = (string) $request['target'];
		$file = (string) $request['file'];
		$editable = $this->editable_files( $type, $target );

		if ( is_wp_error( $editable ) ) {
			return $editable;
		}

		if ( ! in_array( $file, $editable['files'], true ) ) {
			return new WP_Error( 'rest_file_invalid', __( 'This file cannot be edited.', 'flexify-dashboard' ), array( 'status' => 404 ) );
		}

		// The function checks the nonce of the native form; the request was already authorised as a REST call.
		$result = wp_edit_theme_plugin_file(
			array(
				'file'       => $file,
				$type        => $target,
				'newcontent' => (string) $request['content'],
				'nonce'      => wp_create_nonce( 'theme' === $type ? 'edit-theme_' . $target . '_' . $file : 'edit-plugin_' . $file ),
			)
		);

		if ( is_wp_error( $result ) ) {
			$data = $result->get_error_data();
			$message = wp_strip_all_tags( $result->get_error_message() );

			// A PHP error the change caused: core put the old content back, and says where it broke.
			if ( is_array( $data ) && ! empty( $data['message'] ) ) {
				$message .= ' ' . wp_strip_all_tags( (string) $data['message'] ) . ( isset( $data['line'] ) ? ' ' . sprintf( /* translators: %d: line number */ __( '(line %d)', 'flexify-dashboard' ), (int) $data['line'] ) : '' );
			}

			return new WP_Error( $result->get_error_code(), trim( $message ), array( 'status' => 422 ) );
		}

		return rest_ensure_response(
			array(
				'saved' => true,
				'file'  => $file,
			)
		);
	}
}
