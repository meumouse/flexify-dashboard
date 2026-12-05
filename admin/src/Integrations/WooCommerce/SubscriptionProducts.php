<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\WooCommerce;

use WC_Product;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

defined('ABSPATH') || exit;

/**
 * Class SubscriptionProducts
 *
 * WooCommerce Subscriptions in the product editor and the coupons of the panel.
 *
 * The plugin prints its product fields (price, period, trial, sign-up fee, limit) inside the "General"
 * and "Advanced" tabs and saves them from `$_POST`, behind a nonce of its own. The editor reads and
 * writes products through the REST API, so the fields are described to it as one panel of
 * `ProductDataPanels`, and saved here the way `WC_Subscriptions_Admin::save_subscription_meta()`
 * saves them: the regular price follows the subscription price, and the trial and the length stay
 * within the ranges the plugin offers for the period.
 *
 * Subscription plans (the schemes Subscriptions attaches to simple and variable products, and to the
 * whole store) have create, update and delete routes in the plugin but none to read; this class adds
 * the reading ones.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\WooCommerce
 * @author MeuMouse.com
 */
class SubscriptionProducts {

	/**
	 * REST namespace.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const REST_NAMESPACE = 'flexify-dashboard/v1';

	/**
	 * Coupon types the plugin adds that a person can choose on a coupon.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const COUPON_TYPES = array( 'sign_up_fee', 'sign_up_fee_percent', 'recurring_fee', 'recurring_percent' );


	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_filter( 'flexify-dashboard/woocommerce/product-data-panels', array( $this, 'add_panels' ) );
		add_filter( 'flexify-dashboard/woocommerce/js-data', array( $this, 'add_coupon_types' ), 20 );
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
	}


	/**
	 * Describe the plugin's product fields to the product editor.
	 *
	 * @since 2.1.0
	 * @param array $panels Panels by key.
	 * @return array
	 */
	public function add_panels( $panels ) {
		if ( ! Subscriptions::is_active() ) {
			return $panels;
		}

		$periods = array();

		foreach ( Subscriptions::get_periods() as $period ) {
			$periods[ $period['value'] ] = $period['label'];
		}

		$intervals = array();

		foreach ( Subscriptions::get_intervals() as $interval ) {
			$intervals[ (string) $interval['value'] ] = $interval['label'];
		}

		$panels['flexify_subscription_pricing'] = array(
			'title' => __( 'Subscription', 'flexify-dashboard' ),
			'types' => array( 'subscription', 'variable-subscription' ),
			'columns' => 2,
			'save_callback' => array( __CLASS__, 'save_fields' ),
			'groups' => array(
				array(
					'id' => 'pricing',
					'title' => __( 'Price and billing', 'flexify-dashboard' ),
					// A variable subscription is priced on each variation.
					'types' => array( 'subscription' ),
					'fields' => array(
						// In pairs, as the two columns draw them: what is charged, then how often.
						array( 'id' => '_subscription_price', 'type' => 'number', 'label' => __( 'Subscription price', 'flexify-dashboard' ), 'min' => 0, 'step' => 'any' ),
						array( 'id' => '_subscription_sign_up_fee', 'type' => 'number', 'label' => __( 'Sign-up fee', 'flexify-dashboard' ), 'min' => 0, 'step' => 'any' ),
						array( 'id' => '_subscription_period_interval', 'type' => 'select', 'label' => __( 'Billing interval', 'flexify-dashboard' ), 'options' => $intervals, 'default' => '1' ),
						array( 'id' => '_subscription_period', 'type' => 'select', 'label' => __( 'Billing period', 'flexify-dashboard' ), 'options' => $periods, 'default' => 'month' ),
						array(
							'id' => '_subscription_length',
							'type' => 'integer',
							'label' => __( 'Stop renewing after', 'flexify-dashboard' ),
							'description' => __( 'Number of billing periods; 0 renews until cancelled.', 'flexify-dashboard' ),
							'min' => 0,
							'default' => '0',
						),
					),
				),
				array(
					'id' => 'trial',
					'title' => __( 'Free trial', 'flexify-dashboard' ),
					'types' => array( 'subscription' ),
					'fields' => array(
						array( 'id' => '_subscription_trial_length', 'type' => 'integer', 'label' => __( 'Trial length', 'flexify-dashboard' ), 'description' => __( '0 for no trial.', 'flexify-dashboard' ), 'min' => 0, 'default' => '0' ),
						array( 'id' => '_subscription_trial_period', 'type' => 'select', 'label' => __( 'Trial period', 'flexify-dashboard' ), 'options' => $periods, 'default' => 'day' ),
					),
				),
				array(
					'id' => 'options',
					'title' => __( 'Options', 'flexify-dashboard' ),
					'fields' => array(
						array(
							'id' => '_subscription_limit',
							'type' => 'select',
							'label' => __( 'Limit subscription', 'flexify-dashboard' ),
							'description' => __( 'Only allow a customer to have one subscription to this product.', 'flexify-dashboard' ),
							'options' => array(
								'no' => __( 'Do not limit', 'flexify-dashboard' ),
								'active' => __( 'Limit to one active subscription', 'flexify-dashboard' ),
								'any' => __( 'Limit to one of any status', 'flexify-dashboard' ),
							),
							'default' => 'no',
						),
						array(
							'id' => '_subscription_one_time_shipping',
							'type' => 'checkbox',
							'label' => __( 'One time shipping', 'flexify-dashboard' ),
							'description' => __( 'Charge shipping only on the first order; renewals ship for free.', 'flexify-dashboard' ),
						),
					),
				),
			),
		);

		return $panels;
	}


	/**
	 * Save the fields of the panel: the options of any subscription product, and the price and billing
	 * of a simple one.
	 *
	 * @since 2.1.0
	 * @param WC_Product $product Product.
	 * @param array $values Changed values, by meta key.
	 * @return void
	 */
	public static function save_fields( WC_Product $product, array $values ) {
		foreach ( array( '_subscription_limit', '_subscription_one_time_shipping' ) as $key ) {
			if ( array_key_exists( $key, $values ) ) {
				$product->update_meta_data( $key, $values[ $key ] );
			}
		}

		// The editor only draws the price for a simple subscription; a request that sends it for another
		// type would set a regular price on a product priced by its variations.
		if ( $product->is_type( 'subscription' ) ) {
			self::save_pricing( $product, $values );

			return;
		}

		$product->save_meta_data();
	}


	/**
	 * Save the price and billing of a simple subscription product as the plugin's edit screen does.
	 *
	 * @since 2.1.0
	 * @param WC_Product $product Product.
	 * @param array $values Changed values, by meta key.
	 * @return void
	 */
	public static function save_pricing( WC_Product $product, array $values ) {
		$read = static function ( $key ) use ( $product, $values ) {
			return array_key_exists( $key, $values ) ? $values[ $key ] : $product->get_meta( $key );
		};

		$ranges = function_exists( 'wcs_get_subscription_ranges' ) ? wcs_get_subscription_ranges() : array();
		$period = (string) $read( '_subscription_period' );
		$trial_period = (string) $read( '_subscription_trial_period' );

		foreach ( array( '_subscription_period', '_subscription_period_interval', '_subscription_trial_period' ) as $key ) {
			if ( array_key_exists( $key, $values ) ) {
				$product->update_meta_data( $key, (string) $values[ $key ] );
			}
		}

		if ( array_key_exists( '_subscription_sign_up_fee', $values ) ) {
			$product->update_meta_data( '_subscription_sign_up_fee', wc_format_decimal( $values['_subscription_sign_up_fee'] ) );
		}

		// The plugin offers a length and a trial only within the ranges of their period.
		$max_length = isset( $ranges[ $period ] ) ? count( $ranges[ $period ] ) - 1 : 0;
		$max_trial = isset( $ranges[ $trial_period ] ) ? count( $ranges[ $trial_period ] ) - 1 : 0;

		$product->update_meta_data( '_subscription_length', (string) min( absint( $read( '_subscription_length' ) ), $max_length ) );
		$product->update_meta_data( '_subscription_trial_length', (string) min( absint( $read( '_subscription_trial_length' ) ), $max_trial ) );

		if ( array_key_exists( '_subscription_price', $values ) ) {
			$price = wc_format_decimal( $values['_subscription_price'] );

			$product->update_meta_data( '_subscription_price', $price );
			// The regular price follows the subscription price, so the catalogue, sorting and sales show it.
			$product->set_regular_price( $price );
		}

		$product->save();
	}


	/**
	 * The plugin's coupon types, for the coupon form.
	 *
	 * @since 2.1.0
	 * @param array $data Store data.
	 * @return array
	 */
	public function add_coupon_types( $data ) {
		if ( empty( $data['subscriptions'] ) || ! function_exists( 'wc_get_coupon_types' ) ) {
			return $data;
		}

		$types = array();

		foreach ( wc_get_coupon_types() as $value => $label ) {
			if ( in_array( $value, self::COUPON_TYPES, true ) ) {
				$types[] = array(
					'value' => $value,
					'label' => wp_strip_all_tags( (string) $label ),
				);
			}
		}

		$data['subscriptions']['coupon_types'] = $types;

		return $data;
	}


	/**
	 * Register the routes that read subscription plans.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_routes() {
		if ( ! Subscriptions::is_active() || ! class_exists( 'WCS_ATT_Plans_Manager' ) ) {
			return;
		}

		register_rest_route(
			self::REST_NAMESPACE,
			'/woocommerce/subscriptions/plans',
			array(
				'methods' => 'GET',
				'callback' => array( $this, 'get_storewide_plans' ),
				'permission_callback' => array( $this, 'can_manage' ),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/woocommerce/products/(?P<id>\d+)/subscription-plans',
			array(
				'methods' => 'GET',
				'callback' => array( $this, 'get_product_plans' ),
				'permission_callback' => array( $this, 'can_edit_product' ),
			)
		);
	}


	/**
	 * Storewide plans are store settings.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return bool|WP_Error
	 */
	public function can_manage( WP_REST_Request $request ) {
		return \MeuMouse\Flexify_Dashboard\Rest\RestPermissionChecker::check_permissions( $request, 'manage_woocommerce' );
	}


	/**
	 * A product's plans belong to whoever may edit the product.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return bool|WP_Error
	 */
	public function can_edit_product( WP_REST_Request $request ) {
		$allowed = \MeuMouse\Flexify_Dashboard\Rest\RestPermissionChecker::check_permissions( $request, 'edit_products' );

		if ( true !== $allowed ) {
			return $allowed;
		}

		return current_user_can( 'edit_post', (int) $request->get_param( 'id' ) );
	}


	/**
	 * The storewide plans, in their order.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response
	 */
	public function get_storewide_plans() {
		$manager = new \WCS_ATT_Plans_Manager( 'storewide' );

		return new WP_REST_Response( array_map( array( __CLASS__, 'prepare_plan' ), array_values( $manager->read() ) ), 200 );
	}


	/**
	 * A product's own plans, in their order.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_product_plans( WP_REST_Request $request ) {
		$product = wc_get_product( (int) $request->get_param( 'id' ) );

		if ( ! $product ) {
			return new WP_Error( 'invalid_product', __( 'Invalid product.', 'flexify-dashboard' ), array( 'status' => 404 ) );
		}

		$manager = new \WCS_ATT_Plans_Manager( 'product' );

		return new WP_REST_Response( array_map( array( __CLASS__, 'prepare_plan' ), array_values( $manager->read( $product->get_id() ) ) ), 200 );
	}


	/**
	 * A plan in the shape the plugin's plan routes take and answer, so a plan read here goes back
	 * through them unchanged.
	 *
	 * @since 2.1.0
	 * @param array $plan Stored plan.
	 * @return array
	 */
	public static function prepare_plan( $plan ) {
		$plan = (array) $plan;
		$sync = $plan['subscription_payment_sync_date'] ?? 0;

		return array(
			'id' => (string) ( $plan['id'] ?? '' ),
			'subscription_period' => (string) ( $plan['subscription_period'] ?? 'month' ),
			'subscription_period_interval' => (int) ( $plan['subscription_period_interval'] ?? 1 ),
			'subscription_length' => (int) ( $plan['subscription_length'] ?? 0 ),
			'subscription_trial_period' => (string) ( $plan['subscription_trial_period'] ?? '' ),
			'subscription_trial_length' => (int) ( $plan['subscription_trial_length'] ?? 0 ),
			'subscription_signup_fee' => (string) ( $plan['subscription_signup_fee'] ?? '' ),
			'subscription_pricing_method' => (string) ( $plan['subscription_pricing_method'] ?? 'inherit' ),
			'subscription_discount' => (string) ( $plan['subscription_discount'] ?? '' ),
			'subscription_regular_price' => (string) ( $plan['subscription_regular_price'] ?? '' ),
			'subscription_sale_price' => (string) ( $plan['subscription_sale_price'] ?? '' ),
			'subscription_payment_sync_date' => is_array( $sync ) ? array( 'day' => (int) ( $sync['day'] ?? 0 ), 'month' => (int) ( $sync['month'] ?? 0 ) ) : array( 'day' => (int) $sync, 'month' => 0 ),
		);
	}
}
