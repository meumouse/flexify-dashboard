<?php

namespace MeuMouse\Flexify_Dashboard\Pages\WooCommerce;

use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\Subscriptions;
use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;
use MeuMouse\Flexify_Dashboard\Utility\Scripts;

use WP_Screen;

defined('ABSPATH') || exit;

/**
 * Class SubscriptionsPage
 *
 * Replaces the WooCommerce Subscriptions list with the subscriptions screen. Supports High-Performance
 * Order Storage (`admin.php?page=wc-orders--shop_subscription`) and the legacy posts storage
 * (`edit.php?post_type=shop_subscription`); `fd_classic=1` keeps the plugin's own screen.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages\WooCommerce
 * @author MeuMouse.com
 */
class SubscriptionsPage extends ModernScreen {

	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'load-woocommerce_page_wc-orders--shop_subscription', array( $this, 'maybe_take_over_hpos' ), 5 );
		add_action( 'load-edit.php', array( $this, 'maybe_take_over_legacy' ) );
	}


	/**
	 * Check whether the subscriptions screen can be used in this request.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	private function can_take_over() {
		return ! $this->is_classic_requested()
			&& Subscriptions::is_active()
			&& WooCommerce::is_page_enabled( 'subscriptions' )
			&& current_user_can( 'edit_shop_orders' )
			// A build without the screen would leave an empty page where the plugin's list was.
			&& null !== Scripts::get_base_script_path( $this->get_entry() );
	}


	/**
	 * HPOS subscriptions screen.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function maybe_take_over_hpos() {
		if ( ! $this->can_take_over() ) {
			return;
		}

		// Adding and editing a subscription, and the list's own bulk actions and filters submitted as
		// a form, stay with the plugin until the screen has its own.
		$action = isset( $_REQUEST['action'] ) ? sanitize_key( wp_unslash( $_REQUEST['action'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended

		if ( '' !== $action && '-1' !== $action ) {
			return;
		}

		$this->take_over( false );
	}


	/**
	 * Legacy subscriptions list (edit.php?post_type=shop_subscription).
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function maybe_take_over_legacy() {
		if ( WooCommerce::is_hpos_enabled() || ! $this->can_take_over() ) {
			return;
		}

		$screen = get_current_screen();

		if ( ! $screen instanceof WP_Screen || 'edit' !== $screen->base || 'shop_subscription' !== $screen->post_type ) {
			return;
		}

		if ( isset( $_REQUEST['action'] ) && '-1' !== $_REQUEST['action'] ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			return;
		}

		$this->take_over();
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_entry() {
		return 'entries/subscriptions.ts';
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_stylesheet() {
		return 'subscriptions.css';
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_mount_id() {
		return 'fd-subscriptions-page';
	}
}
