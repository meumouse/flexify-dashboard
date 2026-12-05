<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\ACF;

use MeuMouse\Flexify_Dashboard\Pages\ModernScreen;
use MeuMouse\Flexify_Dashboard\Rest\ACF as Routes;

defined('ABSPATH') || exit;

/**
 * Class ACF
 *
 * Brings the fields of Advanced Custom Fields to the panel's own screens: the routes that describe
 * and store them (`Rest\ACF`), and what the screens need to know before they ask.
 *
 * The plugin is optional. Everything here asks `Adapter` first, so a site without ACF gets nothing
 * registered and nothing drawn.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\ACF
 * @author MeuMouse.com
 */
class ACF {

	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		new Routes();
		new Columns();

		// Before ACF's forms, which enqueue at the default priority.
		add_action( 'admin_enqueue_scripts', array( $this, 'keep_form_assets_off_panel_screens' ), 1 );
	}


	/**
	 * Keep the assets of ACF's native forms off the screens the panel replaced.
	 *
	 * ACF's forms enqueue their script, their stylesheet, select2 and the jQuery UI date picker by
	 * the address of the page (`edit-tags.php`, `nav-menus.php`…). On a screen the panel took over
	 * the native form is not there, the fields are drawn by the panel's own kit, and all of that
	 * would be downloaded for nothing.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function keep_form_assets_off_panel_screens() {
		global $wp_filter;

		if ( ! ModernScreen::$taken_over || ! Adapter::is_available() || empty( $wp_filter['admin_enqueue_scripts'] ) ) {
			return;
		}

		foreach ( $wp_filter['admin_enqueue_scripts']->callbacks as $priority => $callbacks ) {
			foreach ( $callbacks as $callback ) {
				if ( self::is_form_callback( $callback['function'] ) ) {
					remove_action( 'admin_enqueue_scripts', $callback['function'], $priority );
				}
			}
		}
	}


	/**
	 * Whether a callback belongs to one of ACF's native forms (`ACF_Form_User`,
	 * `acf_form_taxonomy` and so on: the case varies from one to the other).
	 *
	 * @since 2.1.0
	 * @param mixed $callback Callback of a hook.
	 * @return bool
	 */
	private static function is_form_callback( $callback ) {
		$owner = is_array( $callback ) ? $callback[0] : null;
		$class = is_object( $owner ) ? get_class( $owner ) : ( is_string( $owner ) ? $owner : '' );

		return 0 === stripos( $class, 'acf_form_' );
	}


	/**
	 * Whether a hook holds callbacks of anything other than ACF's own forms.
	 *
	 * The screens that replace a native form warn that plugins added fields to it, by asking
	 * `has_action()`. ACF hooks those actions on every site it is active on, with or without field
	 * groups, and its fields are drawn by the panel: its callbacks are not a reason to warn.
	 *
	 * @since 2.1.0
	 * @param string $hook Name of the hook.
	 * @return bool
	 */
	public static function has_foreign_callbacks( $hook ) {
		global $wp_filter;

		if ( empty( $wp_filter[ $hook ] ) ) {
			return false;
		}

		if ( ! Adapter::is_available() ) {
			return true;
		}

		foreach ( $wp_filter[ $hook ]->callbacks as $callbacks ) {
			foreach ( $callbacks as $callback ) {
				if ( ! self::is_form_callback( $callback['function'] ) ) {
					return true;
				}
			}
		}

		return false;
	}
}
