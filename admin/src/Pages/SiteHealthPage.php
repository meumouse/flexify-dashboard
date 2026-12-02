<?php

namespace MeuMouse\Flexify_Dashboard\Pages;

use MeuMouse\Flexify_Dashboard\Options\Settings;

use WP_Debug_Data;
use WP_Site_Health;

defined('ABSPATH') || exit;

/**
 * Class SiteHealthPage
 *
 * Replaces Tools → Site Health: the status tests and the information about the site.
 *
 * Both are printed with the page instead of asked of a REST route of ours. Plugins add their own
 * tests (`site_status_tests`) and their own information (`debug_information`), and many only do it
 * inside wp-admin; a route would answer the list without them, and a health report that silently
 * leaves a failing test out is worse than none. The tests that take long are still run by the
 * browser, one by one, through the routes core has for them (`wp-site-health/v1/tests/…`).
 *
 * A tab a plugin adds to the native screen (`site_health_navigation_tabs`) keeps the native screen.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages
 * @author MeuMouse.com
 */
class SiteHealthPage extends ModernScreen {

	/**
	 * Option that turns the screen on.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	public const OPTION = 'use_modern_site_health';

	/**
	 * The view of the current request: `status` or `info`.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private $view = 'status';


	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'load-site-health.php', array( $this, 'maybe_take_over' ) );
	}


	/**
	 * Take over the screen.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function maybe_take_over() {
		if ( self::is_classic_requested() || false === Settings::get_setting( self::OPTION, true ) || ! current_user_can( 'view_site_health_checks' ) ) {
			return;
		}

		$tab = isset( $_GET['tab'] ) ? sanitize_key( wp_unslash( $_GET['tab'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended

		if ( ! in_array( $tab, array( '', 'debug' ), true ) ) {
			return;
		}

		$this->view = 'debug' === $tab ? 'info' : 'status';
		$this->take_over();
	}


	/**
	 * The data of the view.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	protected function get_boot_json() {
		$boot = array(
			'view'        => $this->view,
			'status_url'  => admin_url( 'site-health.php' ),
			'info_url'    => admin_url( 'site-health.php?tab=debug' ),
			'ajax_url'    => admin_url( 'admin-ajax.php' ),
			// Core's own nonce for storing the result the admin menu counts from.
			'count_nonce' => wp_create_nonce( 'health-check-site-status-result' ),
		);

		return $boot + ( 'info' === $this->view ? self::get_info() : self::get_tests() );
	}


	/**
	 * The status tests: the quick ones already run, the slow ones as addresses to call.
	 *
	 * @since 2.1.0
	 * @return array {
	 *     @type array[] $results Results of the tests that ran with the page.
	 *     @type array[] $pending Tests to run from the browser: `id`, `label`, `url`.
	 *     @type int     $unrunnable Slow tests of plugins that only the native screen can run.
	 * }
	 */
	public static function get_tests() {
		if ( ! class_exists( 'WP_Site_Health' ) ) {
			require_once ABSPATH . 'wp-admin/includes/class-wp-site-health.php';
		}

		$health = WP_Site_Health::get_instance();
		$tests = WP_Site_Health::get_tests();
		$results = array();
		$pending = array();
		$unrunnable = 0;

		foreach ( (array) $tests['direct'] as $test ) {
			$callback = $test['test'] ?? null;

			if ( is_string( $callback ) && method_exists( $health, 'get_test_' . $callback ) ) {
				$callback = array( $health, 'get_test_' . $callback );
			}

			if ( ! is_callable( $callback ) ) {
				continue;
			}

			/** This filter is documented in wp-admin/includes/class-wp-site-health.php */
			$result = apply_filters( 'site_status_test_result', call_user_func( $callback ) );

			if ( is_array( $result ) ) {
				$results[] = self::prepare_result( $result );
			}
		}

		foreach ( (array) $tests['async'] as $id => $test ) {
			// A test without a REST route runs through an admin-ajax action tied to the native page.
			if ( empty( $test['has_rest'] ) || ! is_string( $test['test'] ?? null ) ) {
				++$unrunnable;
				continue;
			}

			$pending[] = array(
				'id'    => (string) $id,
				'label' => wp_strip_all_tags( (string) ( $test['label'] ?? $id ) ),
				'url'   => esc_url_raw( $test['test'] ),
			);
		}

		return array(
			'results'    => $results,
			'pending'    => $pending,
			'unrunnable' => $unrunnable,
		);
	}


	/**
	 * A test result with only what the screen draws, its markup cleaned.
	 *
	 * @since 2.1.0
	 * @param array $result Result of a test.
	 * @return array
	 */
	private static function prepare_result( array $result ) {
		return array(
			'test'        => (string) ( $result['test'] ?? '' ),
			'label'       => wp_strip_all_tags( (string) ( $result['label'] ?? '' ) ),
			'status'      => in_array( $result['status'] ?? '', array( 'good', 'recommended', 'critical' ), true ) ? $result['status'] : 'recommended',
			'badge'       => wp_strip_all_tags( (string) ( $result['badge']['label'] ?? '' ) ),
			'description' => wp_kses_post( (string) ( $result['description'] ?? '' ) ),
			'actions'     => wp_kses_post( (string) ( $result['actions'] ?? '' ) ),
		);
	}


	/**
	 * The information about the site, and the same as the text people paste into a support request.
	 *
	 * @since 2.1.0
	 * @return array {
	 *     @type array[] $sections Each with `id`, `label`, `description` and `fields` (`id`, `label`, `value`).
	 *     @type string  $report The plain-text report.
	 *     @type string  $sizes_url Route that answers the sizes of the folders, which take long to add up.
	 * }
	 */
	public static function get_info() {
		if ( ! class_exists( 'WP_Debug_Data' ) ) {
			require_once ABSPATH . 'wp-admin/includes/class-wp-debug-data.php';
		}

		WP_Debug_Data::check_for_updates();

		$info = WP_Debug_Data::debug_data();
		$sections = array();

		foreach ( (array) $info as $id => $section ) {
			if ( empty( $section['fields'] ) ) {
				continue;
			}

			$fields = array();

			foreach ( (array) $section['fields'] as $key => $field ) {
				$value = $field['value'] ?? '';

				if ( is_array( $value ) ) {
					$lines = array();

					foreach ( $value as $name => $item ) {
						$lines[] = $name . ': ' . ( is_scalar( $item ) ? $item : wp_json_encode( $item ) );
					}

					$value = implode( "\n", $lines );
				}

				$fields[] = array(
					'id'    => (string) $key,
					'label' => wp_strip_all_tags( (string) ( $field['label'] ?? $key ) ),
					'value' => wp_strip_all_tags( (string) $value ),
				);
			}

			$sections[] = array(
				'id'          => (string) $id,
				'label'       => wp_strip_all_tags( (string) ( $section['label'] ?? $id ) ),
				'description' => wp_strip_all_tags( (string) ( $section['description'] ?? '' ) ),
				'fields'      => $fields,
			);
		}

		return array(
			'sections'  => $sections,
			'report'    => (string) WP_Debug_Data::format( $info, 'debug' ),
			'sizes_url' => is_multisite() ? '' : esc_url_raw( rest_url( 'wp-site-health/v1/directory-sizes' ) ),
		);
	}


	/**
	 * Core's script for this screen looks for the templates of the native markup.
	 *
	 * @since 2.1.0
	 * @return string[]
	 */
	protected function get_native_scripts() {
		return array( 'site-health' );
	}


	/**
	 * Vite entry file.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_entry() {
		return 'entries/site-health.ts';
	}


	/**
	 * Stylesheet used when the manifest names none.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_stylesheet() {
		return 'site-health.css';
	}


	/**
	 * Mount element ID.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_mount_id() {
		return 'fd-site-health-page';
	}
}
