<?php

namespace MeuMouse\Flexify_Dashboard\Pages;

use MeuMouse\Flexify_Dashboard\Options\Settings;
use MeuMouse\Flexify_Dashboard\Options\SiteScreens\Privacy;
use MeuMouse\Flexify_Dashboard\Options\SiteSettingsSchema;

defined('ABSPATH') || exit;

/**
 * Class SiteSettingsPage
 *
 * Replaces the WordPress settings screens (Settings → General, Writing, Reading…) with the panel's
 * settings form. Each native file is its own page load, as in WordPress, so the links plugins and
 * notices point at keep working.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages
 * @author MeuMouse.com
 */
class SiteSettingsPage extends ModernScreen {

	/**
	 * Option that turns the screens on.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	public const OPTION = 'use_modern_site_settings';

	/**
	 * The screen of the current request.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private $screen = '';


	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		// The policy guide is a second native page of the privacy screen; here it is a part of it.
		$files = SiteSettingsSchema::SCREENS + array( 'privacy-guide' => 'privacy-policy-guide.php' );

		foreach ( $files as $screen => $file ) {
			$screen = 'privacy-guide' === $screen ? 'privacy' : $screen;

			add_action(
				'load-' . $file,
				function () use ( $screen ) {
					$this->maybe_take_over( $screen );
				}
			);
		}
	}


	/**
	 * Whether the screens are on. On unless the setting was turned off.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	public static function is_enabled() {
		return false !== Settings::get_setting( self::OPTION, true );
	}


	/**
	 * Take the screen over, when it is one of ours and nothing asks for the native one.
	 *
	 * @since 2.1.0
	 * @param string $screen Screen id.
	 * @return void
	 */
	private function maybe_take_over( $screen ) {
		if ( self::is_classic_requested() || ! self::is_enabled() || ! current_user_can( SiteSettingsSchema::get_capability( $screen ) ) ) {
			return;
		}

		// A plugin's own page under Settings (`?page=`) is never one of these files, but be explicit.
		if ( isset( $_GET['page'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			return;
		}

		$this->screen = $screen;
		$this->take_over();
	}


	/**
	 * The schema of the screen, and what plugins added to the native one.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	protected function get_boot_json() {
		$boot = SiteSettingsSchema::get_boot( $this->screen ) + array(
			'plugin_fields' => self::get_plugin_fields( $this->screen ),
		);

		if ( 'privacy' === $this->screen ) {
			// Plugins suggest their texts on `admin_init`: complete here, missing in a REST request.
			$boot['privacy_guide'] = Privacy::get_guide();
		}

		return $boot;
	}


	/**
	 * Titles of the sections and fields plugins added to a native settings screen.
	 *
	 * They are drawn by callbacks that echo markup, so the panel cannot show them as controls; it
	 * names them and links to the native screen instead. Read here and not in the REST route:
	 * plugins register them on `admin_init`, which a REST request never runs.
	 *
	 * @since 2.1.0
	 * @param string $screen Screen id, which is also the Settings API page name.
	 * @return string[]
	 */
	public static function get_plugin_fields( $screen ) {
		global $wp_settings_sections, $wp_settings_fields;

		$titles = array();

		foreach ( (array) ( $wp_settings_sections[ $screen ] ?? array() ) as $section ) {
			if ( ! empty( $section['title'] ) ) {
				$titles[] = wp_strip_all_tags( (string) $section['title'] );
			}
		}

		foreach ( (array) ( $wp_settings_fields[ $screen ] ?? array() ) as $fields ) {
			foreach ( (array) $fields as $field ) {
				if ( ! empty( $field['title'] ) ) {
					$titles[] = wp_strip_all_tags( (string) $field['title'] );
				}
			}
		}

		return array_values( array_unique( array_filter( $titles ) ) );
	}


	/**
	 * Vite entry file.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_entry() {
		return 'entries/site-settings.ts';
	}


	/**
	 * Stylesheet used when the manifest names none.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_stylesheet() {
		return 'site-settings.css';
	}


	/**
	 * Mount element ID.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_mount_id() {
		return 'fd-site-settings-page';
	}
}
