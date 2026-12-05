<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\WooCommerce;

use MeuMouse\Flexify_Dashboard\Options\Settings;

defined('ABSPATH') || exit;

/**
 * Class WooCommerce
 *
 * Shared helpers for the WooCommerce integration (products and orders pages).
 *
 * @since 3.0.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\WooCommerce
 * @author MeuMouse.com
 */
class WooCommerce {

	/**
	 * Option that stores meta boxes added by extensions to the classic product editor.
	 *
	 * @since 3.0.0
	 * @var string
	 */
	const EXTENSION_META_BOXES_OPTION = 'flexify_dashboard_product_extension_meta_boxes';

	/**
	 * Product data tabs registered by WooCommerce itself.
	 *
	 * @since 3.0.0
	 * @var array
	 */
	const CORE_PRODUCT_DATA_TABS = array( 'general', 'inventory', 'shipping', 'linked_product', 'attribute', 'variations', 'advanced', 'get_more' );


	/**
	 * The setting that turns each replaced WooCommerce screen on, by page key.
	 *
	 * @since 2.1.0
	 * @var array
	 */
	const PAGE_OPTIONS = array(
		'products' => 'use_modern_products_page',
		'orders' => 'use_modern_orders_page',
		'settings' => 'use_modern_store_settings',
		'customers' => 'use_modern_customers_page',
		'analytics' => 'use_modern_analytics_page',
		'status' => 'use_modern_status_page',
		'home' => 'use_modern_store_home',
		'subscriptions' => 'use_modern_subscriptions_page',
	);

	/**
	 * WooCommerce features the screens adapt to. Each one shows or hides a part of a screen, so
	 * the page says which are on instead of the screen probing a route to find out.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const WATCHED_FEATURES = array(
		'analytics',
		'cost_of_goods_sold',
		'fulfillments',
		'order_attribution',
		'order_withdrawal',
		'point_of_sale',
		'block_email_editor',
		'rest-api-v4',
		'custom_order_tables',
	);

	/**
	 * Constructor.
	 *
	 * @since 3.0.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'before_woocommerce_init', array( __CLASS__, 'declare_compatibility' ) );
	}


	/**
	 * Declare compatibility with WooCommerce features (HPOS).
	 *
	 * @since 3.0.0
	 * @return void
	 */
	public static function declare_compatibility() {
		if ( ! class_exists( '\Automattic\WooCommerce\Utilities\FeaturesUtil' ) ) {
			return;
		}

		$plugin_file = FLEXIFY_DASHBOARD_PLUGIN_PATH . 'flexify-dashboard.php';

		\Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility( 'custom_order_tables', $plugin_file, true );
	}


	/**
	 * Check whether WooCommerce is loaded.
	 *
	 * @since 3.0.0
	 * @return bool
	 */
	public static function is_active() {
		return class_exists( 'WooCommerce' ) && function_exists( 'WC' );
	}


	/**
	 * Check whether High-Performance Order Storage is the authoritative store.
	 *
	 * @since 3.0.0
	 * @return bool
	 */
	public static function is_hpos_enabled() {
		if ( ! class_exists( '\Automattic\WooCommerce\Utilities\OrderUtil' ) ) {
			return false;
		}

		return \Automattic\WooCommerce\Utilities\OrderUtil::custom_orders_table_usage_is_enabled();
	}


	/**
	 * Check whether a modern WooCommerce page is enabled in the settings.
	 *
	 * @since 3.0.0
	 * @param string $page products|orders|settings|customers|analytics|status
	 * @return bool
	 */
	public static function is_page_enabled( $page ) {
		if ( ! self::is_active() || ! isset( self::PAGE_OPTIONS[ $page ] ) ) {
			return false;
		}

		$value = Settings::get_setting( self::PAGE_OPTIONS[ $page ], true );

		/**
		 * Filter whether a modern WooCommerce page is enabled.
		 *
		 * @since 3.0.0
		 * @param bool $enabled Whether the page is enabled.
		 * @param string $page products|orders|settings|customers|analytics|status
		 */
		return (bool) apply_filters( 'flexify-dashboard/woocommerce/page-enabled', false !== $value, $page );
	}


	/**
	 * Check whether products should be created and edited in the plugin product editor.
	 *
	 * The native editor stays the default because many extensions add metaboxes to it.
	 *
	 * @since 3.0.0
	 * @return bool
	 */
	public static function is_product_editor_enabled() {
		$enabled = self::is_page_enabled( 'products' ) && true === Settings::get_setting( 'use_modern_product_editor', false );

		/**
		 * Filter whether the plugin product editor is enabled.
		 *
		 * @since 3.0.0
		 * @param bool $enabled Whether the editor is enabled.
		 */
		return (bool) apply_filters( 'flexify-dashboard/woocommerce/product-editor-enabled', $enabled );
	}


	/**
	 * Get the URL of the native orders screen.
	 *
	 * @since 3.0.0
	 * @param array $args Extra query args.
	 * @return string
	 */
	public static function get_native_orders_url( $args = array() ) {
		$base = self::is_hpos_enabled()
			? admin_url( 'admin.php?page=wc-orders' )
			: admin_url( 'edit.php?post_type=shop_order' );

		return add_query_arg( array_merge( array( 'fd_classic' => 1 ), $args ), $base );
	}


	/**
	 * Get the native edit URL of an order.
	 *
	 * @since 3.0.0
	 * @param int $order_id Order ID.
	 * @return string
	 */
	public static function get_native_order_edit_url( $order_id ) {
		if ( self::is_hpos_enabled() ) {
			return add_query_arg(
				array(
					'page' => 'wc-orders',
					'action' => 'edit',
					'id' => absint( $order_id ),
					'fd_classic' => 1,
				),
				admin_url( 'admin.php' )
			);
		}

		return add_query_arg(
			array(
				'post' => absint( $order_id ),
				'action' => 'edit',
				'fd_classic' => 1,
			),
			admin_url( 'post.php' )
		);
	}


	/**
	 * Get order statuses with a semantic color for badges.
	 *
	 * @since 3.0.0
	 * @return array
	 */
	public static function get_order_statuses() {
		if ( ! function_exists( 'wc_get_order_statuses' ) ) {
			return array();
		}

		$colors = array(
			'pending' => 'warning',
			'processing' => 'primary',
			'on-hold' => 'orange',
			'completed' => 'success',
			'cancelled' => 'light',
			'refunded' => 'purple',
			'failed' => 'error',
			'checkout-draft' => 'light',
			'trash' => 'dark',
		);

		$statuses = array();

		foreach ( wc_get_order_statuses() as $key => $label ) {
			$slug = 'wc-' === substr( $key, 0, 3 ) ? substr( $key, 3 ) : $key;

			$statuses[] = array(
				'value' => $slug,
				'label' => $label,
				'color' => isset( $colors[ $slug ] ) ? $colors[ $slug ] : 'info',
			);
		}

		/**
		 * Filter order statuses exposed to the orders page.
		 *
		 * @since 3.0.0
		 * @param array $statuses List of statuses (value, label, color).
		 */
		return apply_filters( 'flexify-dashboard/woocommerce/order-statuses', $statuses );
	}


	/**
	 * Get store data exposed to the WooCommerce pages.
	 *
	 * @since 3.0.0
	 * @return array
	 */
	public static function get_js_data() {
		if ( ! self::is_active() ) {
			return array( 'active' => false );
		}

		$product_types = function_exists( 'wc_get_product_types' ) ? wc_get_product_types() : array();
		$stock_statuses = function_exists( 'wc_get_product_stock_status_options' ) ? wc_get_product_stock_status_options() : array();
		$gateways = array();

		if ( WC()->payment_gateways() ) {
			foreach ( WC()->payment_gateways()->payment_gateways() as $gateway ) {
				if ( 'yes' !== $gateway->enabled ) {
					continue;
				}

				$gateways[] = array(
					'value' => $gateway->id,
					'label' => wp_strip_all_tags( $gateway->get_title() ),
					'refunds' => $gateway->supports( 'refunds' ),
				);
			}
		}

		$shipping_methods = array();

		if ( WC()->shipping() ) {
			foreach ( WC()->shipping()->get_shipping_methods() as $method ) {
				$shipping_methods[] = array(
					'value' => $method->id,
					'label' => wp_strip_all_tags( $method->get_method_title() ),
				);
			}
		}

		$data = array(
			'active' => true,
			'version' => defined( 'WC_VERSION' ) ? WC_VERSION : '',
			'hpos' => self::is_hpos_enabled(),
			'features' => self::get_enabled_features(),
			'pages' => self::get_enabled_pages(),
			'currency' => array(
				'code' => get_woocommerce_currency(),
				'symbol' => html_entity_decode( get_woocommerce_currency_symbol(), ENT_QUOTES, 'UTF-8' ),
				'position' => get_option( 'woocommerce_currency_pos', 'left' ),
				'thousand_separator' => wc_get_price_thousand_separator(),
				'decimal_separator' => wc_get_price_decimal_separator(),
				'decimals' => wc_get_price_decimals(),
			),
			'weight_unit' => get_option( 'woocommerce_weight_unit', 'kg' ),
			'dimension_unit' => get_option( 'woocommerce_dimension_unit', 'cm' ),
			'manage_stock' => 'yes' === get_option( 'woocommerce_manage_stock', 'yes' ),
			'low_stock_amount' => absint( get_option( 'woocommerce_notify_low_stock_amount', 2 ) ),
			'product_editor' => self::is_product_editor_enabled(),
			'product_editor_extensions' => self::is_product_editor_enabled() ? self::get_product_editor_extensions() : array(),
			'tax_classes' => self::get_tax_classes(),
			'taxes_enabled' => wc_tax_enabled(),
			'coupons_enabled' => wc_coupons_enabled(),
			'product_types' => self::to_options( $product_types ),
			'stock_statuses' => self::to_options( $stock_statuses ),
			'order_statuses' => self::get_order_statuses(),
			'payment_gateways' => $gateways,
			'shipping_methods' => $shipping_methods,
			'capabilities' => array(
				'edit_products' => current_user_can( 'edit_products' ),
				'delete_products' => current_user_can( 'delete_products' ),
				'edit_shop_orders' => current_user_can( 'edit_shop_orders' ),
				'delete_shop_orders' => current_user_can( 'delete_shop_orders' ),
				'manage_woocommerce' => current_user_can( 'manage_woocommerce' ),
				'view_woocommerce_reports' => current_user_can( 'view_woocommerce_reports' ),
				'manage_product_terms' => current_user_can( 'manage_product_terms' ),
				'edit_users' => current_user_can( 'edit_users' ),
				'create_users' => current_user_can( 'create_users' ),
			),
			'store' => array(
				'name' => wp_specialchars_decode( get_bloginfo( 'name' ), ENT_QUOTES ),
				'address' => self::get_store_address(),
				'email' => sanitize_email( get_option( 'woocommerce_email_from_address', get_option( 'admin_email' ) ) ),
			),
			'urls' => array(
				'products' => admin_url( 'edit.php?post_type=product' ),
				'classic_products' => admin_url( 'edit.php?post_type=product&fd_classic=1' ),
				'new_product' => admin_url( 'post-new.php?post_type=product' ),
				'product_import' => admin_url( 'edit.php?post_type=product&page=product_importer' ),
				'classic_product_import' => admin_url( 'edit.php?post_type=product&page=product_importer&fd_classic=1' ),
				'product_export' => admin_url( 'edit.php?post_type=product&page=product_exporter' ),
				'product_categories' => admin_url( 'edit-tags.php?taxonomy=product_cat&post_type=product' ),
				'classic_product_categories' => admin_url( 'edit-tags.php?taxonomy=product_cat&post_type=product&fd_classic=1' ),
				'product_tags' => admin_url( 'edit-tags.php?taxonomy=product_tag&post_type=product' ),
				'classic_product_tags' => admin_url( 'edit-tags.php?taxonomy=product_tag&post_type=product&fd_classic=1' ),
				'product_brands' => admin_url( 'edit-tags.php?taxonomy=product_brand&post_type=product' ),
				'classic_product_brands' => admin_url( 'edit-tags.php?taxonomy=product_brand&post_type=product&fd_classic=1' ),
				'product_reviews' => admin_url( 'edit.php?post_type=product&page=product-reviews' ),
				'classic_product_reviews' => admin_url( 'edit.php?post_type=product&page=product-reviews&fd_classic=1' ),
				'orders' => self::is_hpos_enabled() ? admin_url( 'admin.php?page=wc-orders' ) : admin_url( 'edit.php?post_type=shop_order' ),
				'classic_orders' => self::get_native_orders_url(),
				'new_order' => self::is_hpos_enabled() ? admin_url( 'admin.php?page=wc-orders&action=new&fd_classic=1' ) : admin_url( 'post-new.php?post_type=shop_order&fd_classic=1' ),
				'settings' => admin_url( 'admin.php?page=wc-settings' ),
				'users' => admin_url( 'users.php' ),
				'coupons' => admin_url( 'edit.php?post_type=shop_coupon' ),
				'classic_coupons' => admin_url( 'edit.php?post_type=shop_coupon&fd_classic=1' ),
				'product_attributes' => admin_url( 'edit.php?post_type=product&page=product_attributes' ),
				'customers' => admin_url( 'admin.php?page=wc-admin&path=/customers' ),
				'classic_customers' => admin_url( 'admin.php?page=wc-admin&path=/customers&fd_classic=1' ),
				'analytics' => admin_url( 'admin.php?page=wc-admin&path=/analytics/overview' ),
				'classic_analytics' => admin_url( 'admin.php?page=wc-admin&path=/analytics/overview&fd_classic=1' ),
				'status' => admin_url( 'admin.php?page=wc-status' ),
				'classic_status' => admin_url( 'admin.php?page=wc-status&fd_classic=1' ),
				'classic_settings' => admin_url( 'admin.php?page=wc-settings&fd_classic=1' ),
				'home' => admin_url( 'admin.php?page=wc-admin' ),
				'classic_home' => admin_url( 'admin.php?page=wc-admin&fd_classic=1' ),
				'user_edit' => admin_url( 'user-edit.php' ),
			),
		);

		/**
		 * Filter WooCommerce data exposed to the WooCommerce pages.
		 *
		 * @since 3.0.0
		 * @param array $data Store data.
		 */
		return apply_filters( 'flexify-dashboard/woocommerce/js-data', $data );
	}


	/**
	 * Which of the watched WooCommerce features are on.
	 *
	 * @since 2.1.0
	 * @return array Feature id => bool.
	 */
	public static function get_enabled_features() {
		$features = array();

		foreach ( self::WATCHED_FEATURES as $feature ) {
			$features[ $feature ] = class_exists( '\Automattic\WooCommerce\Utilities\FeaturesUtil' )
				&& \Automattic\WooCommerce\Utilities\FeaturesUtil::feature_is_enabled( $feature );
		}

		return $features;
	}


	/**
	 * Which replaced screens are on, so a screen links to its sibling or to the native one.
	 *
	 * @since 2.1.0
	 * @return array Page key => bool.
	 */
	public static function get_enabled_pages() {
		$pages = array();

		foreach ( array_keys( self::PAGE_OPTIONS ) as $page ) {
			$pages[ $page ] = self::is_page_enabled( $page );
		}

		return $pages;
	}


	/**
	 * The store's own address, one line per entry, in the order the base country writes it.
	 *
	 * A printed order needs the shop on it, and WooCommerce already knows how each country lays
	 * an address out; splitting its formatted version keeps that order instead of guessing one.
	 *
	 * @since 4.2.0
	 * @return array
	 */
	private static function get_store_address() {
		$countries = WC()->countries;

		if ( ! $countries ) {
			return array();
		}

		$formatted = $countries->get_formatted_address( array(
			'company' => '',
			'address_1' => $countries->get_base_address(),
			'address_2' => $countries->get_base_address_2(),
			'city' => $countries->get_base_city(),
			'state' => $countries->get_base_state(),
			'postcode' => $countries->get_base_postcode(),
			'country' => $countries->get_base_country(),
		) );

		$lines = array_map( 'wp_strip_all_tags', explode( '<br/>', (string) $formatted ) );

		return array_values( array_filter( array_map( 'trim', $lines ) ) );
	}


	/**
	 * Convert an associative array into select options.
	 *
	 * @since 3.0.0
	 * @param array $items key => label.
	 * @return array
	 */
	private static function to_options( $items ) {
		$options = array();

		foreach ( (array) $items as $value => $label ) {
			$options[] = array(
				'value' => (string) $value,
				'label' => wp_strip_all_tags( (string) $label ),
			);
		}

		return $options;
	}


	/**
	 * Get fields added by extensions to the classic product editor that the plugin editor cannot show.
	 *
	 * Meta boxes are recorded the last time the classic editor was opened; product data tabs are read from their filter.
	 *
	 * @since 3.0.0
	 * @return array
	 */
	public static function get_product_editor_extensions() {
		$extensions = array();

		foreach ( (array) get_option( self::EXTENSION_META_BOXES_OPTION, array() ) as $id => $title ) {
			$extensions[] = array(
				'id' => sanitize_key( $id ),
				'label' => wp_strip_all_tags( (string) $title ),
				'type' => 'meta_box',
			);
		}

		// Extra tabs in the "Product data" box are added through a filter, so they can be read at any time.
		$core_tabs = array_fill_keys( self::CORE_PRODUCT_DATA_TABS, array( 'label' => '' ) );
		$tabs = apply_filters( 'woocommerce_product_data_tabs', $core_tabs ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound
		$drawn = ProductDataPanels::get_panels();

		foreach ( (array) $tabs as $key => $tab ) {
			// A tab whose extension describes its panel is drawn by the editor, not only on the classic screen.
			if ( in_array( $key, self::CORE_PRODUCT_DATA_TABS, true ) || isset( $drawn[ sanitize_key( $key ) ] ) ) {
				continue;
			}

			$extensions[] = array(
				'id' => sanitize_key( $key ),
				'label' => wp_strip_all_tags( is_array( $tab ) && ! empty( $tab['label'] ) ? (string) $tab['label'] : (string) $key ),
				'type' => 'product_data_tab',
			);
		}

		/**
		 * Filter the extension fields the product editor warns about.
		 *
		 * @since 3.0.0
		 * @param array $extensions List of { id, label, type }.
		 */
		return apply_filters( 'flexify-dashboard/woocommerce/product-editor-extensions', $extensions );
	}


	/**
	 * Get tax classes as select options (the standard class has an empty slug).
	 *
	 * @since 3.0.0
	 * @return array
	 */
	private static function get_tax_classes() {
		$options = array(
			array(
				'value' => '',
				'label' => __( 'Standard', 'flexify-dashboard' ),
			),
		);

		if ( ! class_exists( '\WC_Tax' ) ) {
			return $options;
		}

		foreach ( \WC_Tax::get_tax_classes() as $class ) {
			$options[] = array(
				'value' => sanitize_title( $class ),
				'label' => wp_strip_all_tags( $class ),
			);
		}

		return $options;
	}
}
