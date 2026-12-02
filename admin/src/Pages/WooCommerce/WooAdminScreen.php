<?php

namespace MeuMouse\Flexify_Dashboard\Pages\WooCommerce;

use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;

defined('ABSPATH') || exit;

/**
 * Class WooAdminScreen
 *
 * Base class for the screens WooCommerce draws with its own React app, under
 * `admin.php?page=wc-admin&path=…` (customers, analytics). The page is one URL for all of them,
 * told apart by `path`, so a screen claims the paths it answers and leaves the rest to WooCommerce.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages\WooCommerce
 * @author MeuMouse.com
 */
abstract class WooAdminScreen extends ModernScreen {

	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'load-woocommerce_page_wc-admin', array( $this, 'maybe_take_over_wc_admin' ) );
	}


	/**
	 * The `path` values this screen answers. A value ending in `*` claims every path below it.
	 *
	 * @since 2.1.0
	 * @return string[]
	 */
	abstract protected function get_paths();


	/**
	 * The page key for `WooCommerce::is_page_enabled()`.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	abstract protected function get_page_key();


	/**
	 * The capability the native screen asks for.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_capability() {
		return 'view_woocommerce_reports';
	}


	/**
	 * Whether a `path` belongs to this screen.
	 *
	 * @since 2.1.0
	 * @param string $path The requested path, e.g. `/analytics/revenue`.
	 * @return bool
	 */
	public function claims( $path ) {
		foreach ( $this->get_paths() as $claimed ) {
			if ( '*' === substr( $claimed, -1 ) ) {
				if ( 0 === strpos( $path, rtrim( $claimed, '*' ) ) ) {
					return true;
				}
			} elseif ( $claimed === $path ) {
				return true;
			}
		}

		return false;
	}


	/**
	 * Take over the wc-admin page when the path is one of this screen's.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function maybe_take_over_wc_admin() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$path = isset( $_GET['path'] ) ? sanitize_text_field( wp_unslash( $_GET['path'] ) ) : '/';

		if ( $this->is_classic_requested() || ! $this->claims( $path ) || ! WooCommerce::is_page_enabled( $this->get_page_key() ) || ! current_user_can( $this->get_capability() ) ) {
			return;
		}

		$this->take_over( false );

		// After WooCommerce enqueues its app (priority 15) and every extension that hangs on it.
		add_action( 'admin_enqueue_scripts', array( $this, 'remove_wc_admin_app' ), PHP_INT_MAX );
	}


	/**
	 * Keep the WooCommerce app off this page.
	 *
	 * The app would boot into a `#root` the buffer has already thrown away and fail loudly in the
	 * console. Extensions enqueue their wc-admin pages with the app as a dependency, and a
	 * dependency comes back with whoever needs it, so everything that leans on the app goes too.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function remove_wc_admin_app() {
		$app = defined( 'WC_ADMIN_APP' ) ? WC_ADMIN_APP : 'wc-admin-app';
		$scripts = wp_scripts();

		foreach ( $scripts->queue as $handle ) {
			if ( $handle === $app || $this->depends_on( $scripts, $handle, $app ) ) {
				wp_dequeue_script( $handle );
			}
		}

		foreach ( array( $app, 'wc-material-icons', 'wc-onboarding' ) as $style ) {
			wp_dequeue_style( $style );
		}
	}


	/**
	 * Whether a script needs another, directly or through its dependencies.
	 *
	 * @since 2.1.0
	 * @param \WP_Scripts $scripts Registered scripts.
	 * @param string      $handle The script to check.
	 * @param string      $target The dependency looked for.
	 * @param array       $seen Handles already visited (dependency cycles exist in the wild).
	 * @return bool
	 */
	private function depends_on( $scripts, $handle, $target, &$seen = array() ) {
		if ( isset( $seen[ $handle ] ) || ! isset( $scripts->registered[ $handle ] ) ) {
			return false;
		}

		$seen[ $handle ] = true;

		foreach ( (array) $scripts->registered[ $handle ]->deps as $dependency ) {
			if ( $dependency === $target || $this->depends_on( $scripts, $dependency, $target, $seen ) ) {
				return true;
			}
		}

		return false;
	}
}
