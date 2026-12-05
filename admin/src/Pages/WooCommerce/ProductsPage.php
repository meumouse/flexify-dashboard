<?php

namespace MeuMouse\Flexify_Dashboard\Pages\WooCommerce;

use MeuMouse\Flexify_Dashboard\Integrations\ACF\Adapter as ACF_Adapter;
use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;

use WP_Screen;

defined('ABSPATH') || exit;

/**
 * Class ProductsPage
 *
 * Replaces the WooCommerce products list (edit.php?post_type=product) with the
 * products screen (Vue), and every catalog screen WooCommerce registers an address for
 * (categories, tags, brands, attributes, reviews, coupons, import, export) with the view of
 * that screen, at that same address: the menu item WordPress registered keeps being the link.
 *
 * @since 3.0.0
 * @package MeuMouse\Flexify_Dashboard\Pages\WooCommerce
 * @author MeuMouse.com
 */
class ProductsPage extends ModernScreen {

	/**
	 * Product taxonomies with a view of their own, and the name of the view.
	 *
	 * @since 2.1.0
	 * @var array<string, string>
	 */
	private const TAXONOMY_VIEWS = array(
		'product_cat'   => 'categories',
		'product_tag'   => 'tags',
		'product_brand' => 'brands',
	);

	/**
	 * The catalog view the current address stands for; empty for the products list.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private $view = '';


	/**
	 * Constructor.
	 *
	 * @since 3.0.0
	 * @return void
	 */
	public function __construct() {
		// Before priority 30, which is where WooCommerce's onboarding redirect sits.
		add_action( 'current_screen', array( $this, 'keep_onboarding_off_the_products_screen' ), 5 );
		add_action( 'load-edit.php', array( $this, 'maybe_take_over' ) );
		add_action( 'load-post.php', array( $this, 'maybe_redirect_to_editor' ) );
		add_action( 'load-post-new.php', array( $this, 'maybe_redirect_to_editor' ) );
		add_action( 'add_meta_boxes_product', array( $this, 'remember_extension_meta_boxes' ), PHP_INT_MAX );
		add_action( 'load-edit-tags.php', array( $this, 'maybe_take_over_taxonomy' ) );
		add_action( 'load-product_page_product_attributes', array( $this, 'take_over_attributes' ) );
		add_action( 'load-product_page_product-reviews', array( $this, 'take_over_reviews' ) );
		add_action( 'load-product_page_product_importer', array( $this, 'take_over_importer' ) );
		add_action( 'load-product_page_product_exporter', array( $this, 'take_over_exporter' ) );
	}


	/**
	 * Whether the request is a plain visit to a screen this one may replace.
	 *
	 * Only plain visits: the classic screen's own actions (a bulk action, a row link, a form) post
	 * or carry an argument of their own, and keep working there.
	 *
	 * @since 2.1.0
	 * @param string   $capability What the user must be allowed to do.
	 * @param string[] $native_args Arguments that mean the native screen is doing something.
	 * @return bool
	 */
	private function is_plain_visit( $capability, array $native_args = array( 'action' ) ) {
		if ( $this->is_classic_requested() || ! WooCommerce::is_page_enabled( 'products' ) || ! current_user_can( $capability ) ) {
			return false;
		}

		if ( isset( $_SERVER['REQUEST_METHOD'] ) && 'GET' !== $_SERVER['REQUEST_METHOD'] ) { // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
			return false;
		}

		foreach ( $native_args as $argument ) {
			// The lists send `action=-1` along with a filter or a search, which is no action.
			if ( isset( $_REQUEST[ $argument ] ) && '-1' !== $_REQUEST[ $argument ] ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
				return false;
			}
		}

		return true;
	}


	/**
	 * Replace the current screen with a catalog view.
	 *
	 * @since 2.1.0
	 * @param string $view Name of the view, as the app's routes know it.
	 * @return void
	 */
	private function show_view( $view ) {
		$this->view = $view;
		$this->take_over();
	}


	/**
	 * Replace the terms screen of the product categories, tags and brands.
	 *
	 * Attribute taxonomies (`pa_…`) keep the native screen: their values are edited inside the
	 * attributes view, which has no address per attribute.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function maybe_take_over_taxonomy() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$name = isset( $_GET['taxonomy'] ) ? sanitize_key( wp_unslash( $_GET['taxonomy'] ) ) : '';
		$taxonomy = isset( self::TAXONOMY_VIEWS[ $name ] ) ? get_taxonomy( $name ) : false;

		if ( $taxonomy && $this->is_plain_visit( $taxonomy->cap->manage_terms, array( 'action', 'delete_tags' ) ) ) {
			$this->show_view( self::TAXONOMY_VIEWS[ $name ] );
		}
	}


	/**
	 * Replace Products → Attributes. Editing or deleting one attribute by link stays native.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function take_over_attributes() {
		if ( $this->is_plain_visit( 'manage_product_terms', array( 'action', 'edit', 'delete' ) ) ) {
			$this->show_view( 'attributes' );
		}
	}


	/**
	 * Replace Products → Reviews.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function take_over_reviews() {
		if ( $this->is_plain_visit( 'moderate_comments' ) ) {
			$this->show_view( 'reviews' );
		}
	}


	/**
	 * Replace the first step of WooCommerce's product importer. Its later steps (`step=mapping`…)
	 * are where a file with unknown columns is mapped by hand, and stay native.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function take_over_importer() {
		if ( $this->is_plain_visit( 'import', array( 'action', 'step', 'file' ) ) && current_user_can( 'edit_products' ) ) {
			$this->show_view( 'import' );
		}
	}


	/**
	 * Replace WooCommerce's product exporter.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function take_over_exporter() {
		if ( $this->is_plain_visit( 'export' ) && current_user_can( 'edit_products' ) ) {
			$this->show_view( 'export' );
		}
	}


	/**
	 * Stop WooCommerce sending the products screen to its onboarding task list.
	 *
	 * While a store has no published products, WooCommerce redirects every visit to
	 * `edit.php?post_type=product` to `admin.php?page=wc-admin&task=products`. It does that on
	 * `current_screen` at priority 30, before the `load-edit.php` where this screen takes over,
	 * so the redirect wins and this screen is unreachable on a new store — including when the
	 * product editor sends someone to `edit.php?post_type=product#/product/123`, which lands on
	 * the task list with the route still in the address bar and nothing to answer it.
	 *
	 * The callback is registered on an instance WooCommerce keeps to itself and guarded by no
	 * filter, so it is removed by name, and only on the screen this plugin is replacing.
	 *
	 * @since 4.0.0
	 * @return void
	 */
	public function keep_onboarding_off_the_products_screen() {
		if ( $this->is_classic_requested() || ! WooCommerce::is_page_enabled( 'products' ) ) {
			return;
		}

		$screen = get_current_screen();

		if ( ! $screen instanceof \WP_Screen || 'edit' !== $screen->base || 'product' !== $screen->post_type ) {
			return;
		}

		$hook = isset( $GLOBALS['wp_filter']['current_screen'] ) ? $GLOBALS['wp_filter']['current_screen'] : null;

		if ( ! $hook instanceof \WP_Hook || empty( $hook->callbacks[30] ) ) {
			return;
		}

		foreach ( $hook->callbacks[30] as $registered ) {
			$callback = isset( $registered['function'] ) ? $registered['function'] : null;

			if ( is_array( $callback ) && isset( $callback[1] ) && 'maybe_redirect_to_add_product_tasklist' === $callback[1] ) {
				remove_action( 'current_screen', $callback, 30 );
			}
		}
	}


	/**
	 * Remember meta boxes added by extensions to the classic product editor.
	 *
	 * The product editor cannot render them, so it warns the user and links to the classic editor.
	 *
	 * @since 3.0.0
	 * @return void
	 */
	public function remember_extension_meta_boxes() {
		global $wp_meta_boxes;

		$core = array(
			'submitdiv',
			'postexcerpt',
			'postimagediv',
			'product_catdiv',
			'tagsdiv-product_tag',
			'product_branddiv',
			'woocommerce-product-data',
			'woocommerce-product-images',
			'commentsdiv',
			'commentstatusdiv',
			'slugdiv',
			'authordiv',
			'postcustom',
			'pageparentdiv',
			'revisionsdiv',
			'trackbacksdiv',
		);

		$found = array();
		// A field group of Advanced Custom Fields is a box named `acf-<group key>`. The product
		// editor draws those itself, and names the fields it cannot draw in a notice of its own.
		$draws_acf = ACF_Adapter::is_available();

		foreach ( (array) ( $wp_meta_boxes['product'] ?? array() ) as $context ) {
			foreach ( (array) $context as $priority ) {
				foreach ( (array) $priority as $id => $box ) {
					if ( empty( $box ) || in_array( $id, $core, true ) ) {
						continue;
					}

					if ( $draws_acf && 0 === strpos( (string) $id, 'acf-group_' ) ) {
						continue;
					}

					$found[ $id ] = wp_strip_all_tags( is_array( $box ) && isset( $box['title'] ) ? (string) $box['title'] : (string) $id );
				}
			}
		}

		ksort( $found );

		if ( get_option( WooCommerce::EXTENSION_META_BOXES_OPTION ) !== $found ) {
			update_option( WooCommerce::EXTENSION_META_BOXES_OPTION, $found, false );
		}
	}


	/**
	 * Send product edit/create screens to the product editor when it is enabled.
	 *
	 * @since 3.0.0
	 * @return void
	 */
	public function maybe_redirect_to_editor() {
		if ( $this->is_classic_requested() || ! WooCommerce::is_product_editor_enabled() || ! current_user_can( 'edit_products' ) ) {
			return;
		}

		// phpcs:disable WordPress.Security.NonceVerification.Recommended
		$post_id = isset( $_GET['post'] ) ? absint( $_GET['post'] ) : 0;
		$action = isset( $_GET['action'] ) ? sanitize_key( wp_unslash( $_GET['action'] ) ) : '';
		$post_type = isset( $_GET['post_type'] ) ? sanitize_key( wp_unslash( $_GET['post_type'] ) ) : '';
		// phpcs:enable

		if ( isset( $_SERVER['REQUEST_METHOD'] ) && 'GET' !== $_SERVER['REQUEST_METHOD'] ) { // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
			return;
		}

		$base = admin_url( 'edit.php?post_type=product' );

		if ( $post_id && 'edit' === $action && 'product' === get_post_type( $post_id ) ) {
			wp_safe_redirect( $base . '#/product/' . $post_id );
			exit;
		}

		if ( ! $post_id && 'product' === $post_type && false !== strpos( (string) $GLOBALS['pagenow'], 'post-new.php' ) ) {
			wp_safe_redirect( $base . '#/new' );
			exit;
		}
	}


	/**
	 * Replace the products list when enabled, and the coupons list with the coupons view.
	 *
	 * @since 3.0.0
	 * @return void
	 */
	public function maybe_take_over() {
		$screen = get_current_screen();

		if ( $screen instanceof WP_Screen && 'edit' === $screen->base && 'shop_coupon' === $screen->post_type ) {
			if ( $this->is_plain_visit( 'edit_shop_coupons' ) && wc_coupons_enabled() ) {
				$this->show_view( 'coupons' );
			}

			return;
		}

		if ( $this->is_classic_requested() || ! WooCommerce::is_page_enabled( 'products' ) || ! current_user_can( 'edit_products' ) ) {
			return;
		}

		if ( ! $screen instanceof WP_Screen || 'edit' !== $screen->base || 'product' !== $screen->post_type ) {
			return;
		}

		// Keep native bulk/row actions triggered by URL (e.g. trash links from other plugins).
		if ( isset( $_REQUEST['action'] ) && '-1' !== $_REQUEST['action'] ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			return;
		}

		$this->take_over();
	}


	/**
	 * Which view of the catalog the address stands for.
	 *
	 * Always sent, the empty one included: a block left out would let the view of the previous
	 * address answer for this one when the shell swaps screens.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	protected function get_boot_json() {
		return array( 'view' => $this->view );
	}


	/**
	 * Core's scripts for the native terms screen, which fail without its form and its table.
	 *
	 * @since 2.1.0
	 * @return string[]
	 */
	protected function get_native_scripts() {
		return in_array( $this->view, self::TAXONOMY_VIEWS, true ) ? array( 'admin-tags', 'inline-edit-tax' ) : array();
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_entry() {
		return 'entries/products.ts';
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_stylesheet() {
		return 'products.css';
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_mount_id() {
		return 'fd-products-page';
	}
}
