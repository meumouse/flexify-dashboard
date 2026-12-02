<?php

namespace MeuMouse\Flexify_Dashboard\Pages;

use MeuMouse\Flexify_Dashboard\Options\Settings;

defined('ABSPATH') || exit;

/**
 * Class FileEditorPage
 *
 * Replaces Appearance → Theme File Editor and Plugins → Plugin File Editor. The files come from the
 * `files` routes; the page prints which themes or plugins there are to choose from, and the one the
 * address names.
 *
 * With `DISALLOW_FILE_EDIT` nobody has the capability, WordPress refuses the native screens, and
 * this one is never reached either.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages
 * @author MeuMouse.com
 */
class FileEditorPage extends ModernScreen {

	/**
	 * Option that turns the screens on.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	public const OPTION = 'use_modern_file_editor';

	/**
	 * `theme` or `plugin`.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private $type = 'theme';


	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		foreach ( array( 'theme' => 'theme-editor.php', 'plugin' => 'plugin-editor.php' ) as $type => $file ) {
			add_action(
				'load-' . $file,
				function () use ( $type ) {
					$this->maybe_take_over( $type );
				}
			);
		}
	}


	/**
	 * Take over an editor, on a plain visit.
	 *
	 * @since 2.1.0
	 * @param string $type `theme` or `plugin`.
	 * @return void
	 */
	private function maybe_take_over( $type ) {
		if ( self::is_classic_requested() || false === Settings::get_setting( self::OPTION, true ) || ! current_user_can( 'theme' === $type ? 'edit_themes' : 'edit_plugins' ) ) {
			return;
		}

		if ( isset( $_SERVER['REQUEST_METHOD'] ) && 'GET' !== $_SERVER['REQUEST_METHOD'] ) { // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
			return;
		}

		$this->type = $type;
		$this->take_over();
	}


	/**
	 * What there is to edit, and what the address asks to open.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	protected function get_boot_json() {
		$targets = array();

		// phpcs:disable WordPress.Security.NonceVerification.Recommended
		if ( 'theme' === $this->type ) {
			foreach ( wp_get_themes() as $stylesheet => $theme ) {
				$targets[] = array(
					'value' => (string) $stylesheet,
					'label' => (string) $theme->display( 'Name', false ),
				);
			}

			$target = isset( $_GET['theme'] ) ? sanitize_text_field( wp_unslash( $_GET['theme'] ) ) : get_stylesheet();
		} else {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';

			foreach ( get_plugins() as $file => $plugin ) {
				$targets[] = array(
					'value' => (string) $file,
					'label' => wp_strip_all_tags( (string) $plugin['Name'] ),
				);
			}

			$target = isset( $_GET['plugin'] ) ? sanitize_text_field( wp_unslash( $_GET['plugin'] ) ) : '';
		}

		$file = isset( $_GET['file'] ) ? sanitize_text_field( wp_unslash( $_GET['file'] ) ) : '';
		// phpcs:enable

		if ( ! in_array( $target, wp_list_pluck( $targets, 'value' ), true ) ) {
			$target = (string) ( $targets[0]['value'] ?? '' );
		}

		return array(
			'type'    => $this->type,
			'targets' => $targets,
			'target'  => $target,
			'file'    => $file,
			// The active theme, and plugins that are running: a mistake in them shows on the site at once.
			'live'    => 'theme' === $this->type ? array( get_stylesheet(), get_template() ) : array_values( (array) get_option( 'active_plugins', array() ) ),
		);
	}


	/**
	 * Core's script for the native editor form, with the code editor it starts.
	 *
	 * @since 2.1.0
	 * @return string[]
	 */
	protected function get_native_scripts() {
		return array( 'wp-theme-plugin-editor' );
	}


	/**
	 * Vite entry file.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_entry() {
		return 'entries/file-editor.ts';
	}


	/**
	 * Stylesheet used when the manifest names none.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_stylesheet() {
		return 'file-editor.css';
	}


	/**
	 * Mount element ID.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_mount_id() {
		return 'fd-file-editor-page';
	}
}
