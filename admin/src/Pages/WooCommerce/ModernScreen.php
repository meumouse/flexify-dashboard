<?php

namespace MeuMouse\Flexify_Dashboard\Pages\WooCommerce;

use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;
use MeuMouse\Flexify_Dashboard\Utility\Scripts;

use WP_Query;

defined('ABSPATH') || exit;

/**
 * Class ModernScreen
 *
 * Base class that replaces a native WooCommerce admin screen with the plugin app.
 * The native screen stays available with the `fd_classic=1` query argument.
 *
 * @since 3.0.0
 * @package MeuMouse\Flexify_Dashboard\Pages\WooCommerce
 * @author MeuMouse.com
 */
abstract class ModernScreen {

	/**
	 * Whether a screen of the panel replaced this request's page.
	 *
	 * @since 2.1.0
	 * @var bool
	 */
	public static $taken_over = false;

	/**
	 * Vite entry file relative to app/src (e.g. entries/products.ts).
	 *
	 * @since 3.0.0
	 * @return string
	 */
	abstract protected function get_entry();

	/**
	 * CSS file name inside app/dist/assets/styles.
	 *
	 * @since 3.0.0
	 * @return string
	 */
	abstract protected function get_stylesheet();

	/**
	 * Mount element ID.
	 *
	 * @since 3.0.0
	 * @return string
	 */
	abstract protected function get_mount_id();


	/**
	 * Check whether the classic screen was explicitly requested.
	 *
	 * @since 3.0.0
	 * @return bool
	 */
	protected function is_classic_requested() {
		return isset( $_GET['fd_classic'] ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
	}


	/**
	 * Take over the current screen.
	 *
	 * @since 3.0.0
	 * @param bool $disable_main_query Whether to stop WordPress from querying posts.
	 * @return void
	 */
	protected function take_over( $disable_main_query = true ) {
		self::$taken_over = true;

		if ( $disable_main_query ) {
			add_filter( 'pre_get_posts', array( $this, 'modify_main_query' ) );
		}

		add_filter( 'admin_body_class', array( $this, 'add_body_class' ) );

		/*
		 * WooCommerce embeds its own header (title, activity panel) on the screens it "connects",
		 * printed on `in_admin_header` before the buffer below starts. Over this screen it was a
		 * second title bar and a second <h1>; disconnecting the page drops it and its scripts.
		 */
		add_filter( 'woocommerce_navigation_is_connected_page', '__return_false' );

		add_action( 'in_admin_header', array( $this, 'start_output_buffer' ), 999 );
		add_action( 'admin_footer', array( $this, 'render_mount' ), 0 );
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue_assets' ) );
	}


	/**
	 * Stop the main list query (the app loads data through the REST API).
	 *
	 * @since 3.0.0
	 * @param WP_Query $query Query.
	 * @return WP_Query
	 */
	public function modify_main_query( $query ) {
		if ( $query instanceof WP_Query && $query->is_main_query() && is_admin() ) {
			$query->set( 'posts_per_page', 1 );
			$query->set( 'no_found_rows', true );
		}

		return $query;
	}


	/**
	 * Add body classes used by the admin shell.
	 *
	 * @since 3.0.0
	 * @param string $classes Body classes.
	 * @return string
	 */
	public function add_body_class( $classes ) {
		return $classes . ' flexify-dashboard-custom-page fd-woocommerce-page';
	}


	/**
	 * Start capturing the native screen output.
	 *
	 * @since 3.0.0
	 * @return void
	 */
	public function start_output_buffer() {
		ob_start();
	}


	/**
	 * Discard the native output and print the mount point.
	 *
	 * @since 3.0.0
	 * @return void
	 */
	public function render_mount() {
		if ( ob_get_level() > 0 ) {
			ob_end_clean();
		}

		printf( '<div id="%s"></div>', esc_attr( $this->get_mount_id() ) );

		$boot = $this->get_boot_json();

		if ( null !== $boot ) {
			printf(
				'<script type="application/json" id="%s">%s</script>',
				esc_attr( $this->get_mount_id() . '-data' ),
				wp_json_encode( $boot, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE ) // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- JSON with tags and ampersands hex-escaped.
			);
		}
	}


	/**
	 * Data the screen starts from, printed as JSON next to the mount point (`{mount id}-data`).
	 *
	 * For data that only exists inside an admin request (AGENTS.md, section 1). Screens that read
	 * everything through REST print nothing.
	 *
	 * @since 2.1.0
	 * @return array|null
	 */
	protected function get_boot_json() {
		return null;
	}


	/**
	 * Enqueue the app assets and store data.
	 *
	 * @since 3.0.0
	 * @return void
	 */
	public function enqueue_assets() {
		$base_url = plugins_url( 'flexify-dashboard/' );
		$script_name = Scripts::get_base_script_path( $this->get_entry() );

		// Prefer the stylesheet the manifest attaches to the entry; the declared name is the fallback.
		$stylesheet = Scripts::get_stylesheet_path( $this->get_entry() );

		if ( ! $stylesheet ) {
			$stylesheet = 'assets/styles/' . $this->get_stylesheet();
		}

		$style_path = $base_url . 'app/dist/' . $stylesheet;

		wp_enqueue_style( 'flexify-dashboard-' . sanitize_title( $this->get_mount_id() ), $style_path, array(), FLEXIFY_DASHBOARD_VERSION );
		wp_enqueue_media();

		add_filter(
			'flexify-dashboard/style-layering/exclude',
			function( $excluded_patterns ) use ( $style_path ) {
				$excluded_patterns[] = $style_path;

				return $excluded_patterns;
			}
		);

		if ( ! $script_name ) {
			return;
		}

		wp_print_script_tag(
			array(
				'id' => 'fd-woocommerce-script',
				'src' => $base_url . "app/dist/{$script_name}",
				'type' => 'module',
				'woocommerce-data' => wp_json_encode( WooCommerce::get_js_data() ),
			)
		);
	}


	/**
	 * Take scripts off the page, with everything that needs them.
	 *
	 * For scripts that drive the native screen this one replaced: with its markup gone, they fail in
	 * the console. Extensions enqueue their own scripts with them as a dependency, and a dependency
	 * comes back with whoever needs it, so the dependents go too.
	 *
	 * @since 2.1.0
	 * @param string[] $handles Script handles.
	 * @return void
	 */
	protected function dequeue_with_dependents( array $handles ) {
		$scripts = wp_scripts();

		foreach ( $scripts->queue as $handle ) {
			if ( in_array( $handle, $handles, true ) || $this->depends_on( $scripts, $handle, $handles ) ) {
				wp_dequeue_script( $handle );
			}
		}

		foreach ( $handles as $handle ) {
			wp_dequeue_style( $handle );
		}
	}


	/**
	 * Whether a script needs one of the given ones, directly or through its dependencies.
	 *
	 * @since 2.1.0
	 * @param \WP_Scripts $scripts Registered scripts.
	 * @param string      $handle The script to check.
	 * @param string[]    $targets The dependencies looked for.
	 * @param array       $seen Handles already visited (dependency cycles exist in the wild).
	 * @return bool
	 */
	private function depends_on( $scripts, $handle, array $targets, &$seen = array() ) {
		if ( isset( $seen[ $handle ] ) || ! isset( $scripts->registered[ $handle ] ) ) {
			return false;
		}

		$seen[ $handle ] = true;

		foreach ( (array) $scripts->registered[ $handle ]->deps as $dependency ) {
			if ( in_array( $dependency, $targets, true ) || $this->depends_on( $scripts, $dependency, $targets, $seen ) ) {
				return true;
			}
		}

		return false;
	}
}
