<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\Subscriptions;
use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;

use Exception;
use WC_Data_Store;
use WC_Subscription;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

defined('ABSPATH') || exit;

/**
 * Class WooCommerceSubscriptions
 *
 * Routes of the subscriptions screen that `wc/v3/subscriptions` does not answer: a list filtered and
 * sorted the way the plugin's own screen does it (by next payment, payment method, product), the
 * counts per status, and status changes that are checked first.
 *
 * `wc/v3` sets a status raw, or through `transition_status`, which throws a plain exception on a
 * transition the gateway does not allow — WooCommerce's controller does not catch it, and the client
 * gets a 500. Here every change is asked of `can_be_updated_to()` before it is made, and runs through
 * the same methods the plugin's bulk actions use.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class WooCommerceSubscriptions {

	/**
	 * REST namespace.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const REST_NAMESPACE = 'flexify-dashboard/v1';

	/**
	 * Most subscriptions a bulk action changes in one request.
	 *
	 * @since 2.1.0
	 * @var int
	 */
	const BULK_LIMIT = 100;

	/**
	 * Sort keys and the subscription date each one reads.
	 *
	 * @since 2.1.0
	 * @var array
	 */
	const DATE_ORDERBY = array(
		'start' => '_schedule_start',
		'next_payment' => '_schedule_next_payment',
		'end' => '_schedule_end',
	);

	/**
	 * Actions of the list, by the name the screen sends.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const ACTIONS = array( 'active', 'on-hold', 'cancel', 'cancel-now', 'trash', 'untrash', 'delete' );


	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
	}


	/**
	 * Register REST routes.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_routes() {
		if ( ! Subscriptions::is_active() ) {
			return;
		}

		register_rest_route(
			self::REST_NAMESPACE,
			'/woocommerce/subscriptions',
			array(
				'methods' => 'GET',
				'callback' => array( $this, 'get_items' ),
				'permission_callback' => array( $this, 'can_edit' ),
				'args' => array(
					'status' => array(
						'type' => 'string',
						'default' => 'any',
						'sanitize_callback' => 'sanitize_key',
					),
					'search' => array(
						'type' => 'string',
						'sanitize_callback' => 'sanitize_text_field',
					),
					'product' => array(
						'type' => 'integer',
						'sanitize_callback' => 'absint',
					),
					'customer' => array(
						'type' => 'integer',
						'sanitize_callback' => 'absint',
					),
					'order_id' => array(
						'description' => __( 'Subscriptions an order started, renewed, switched or resubscribed.', 'flexify-dashboard' ),
						'type' => 'integer',
						'sanitize_callback' => 'absint',
					),
					'payment_method' => array(
						'type' => 'string',
						'sanitize_callback' => 'sanitize_text_field',
					),
					'gifted' => array(
						'type' => 'string',
						'enum' => array( '', 'yes', 'no' ),
						'default' => '',
					),
					'next_payment_after' => array(
						'type' => 'string',
						'sanitize_callback' => 'sanitize_text_field',
					),
					'next_payment_before' => array(
						'type' => 'string',
						'sanitize_callback' => 'sanitize_text_field',
					),
					'orderby' => array(
						'type' => 'string',
						'enum' => array( 'date', 'id', 'start', 'next_payment', 'end' ),
						'default' => 'date',
					),
					'order' => array(
						'type' => 'string',
						'enum' => array( 'asc', 'desc' ),
						'default' => 'desc',
					),
					'page' => array(
						'type' => 'integer',
						'default' => 1,
						'minimum' => 1,
						'sanitize_callback' => 'absint',
					),
					'per_page' => array(
						'type' => 'integer',
						'default' => 20,
						'minimum' => 1,
						'maximum' => 100,
						'sanitize_callback' => 'absint',
					),
				),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/woocommerce/subscriptions/summary',
			array(
				'methods' => 'GET',
				'callback' => array( $this, 'get_summary' ),
				'permission_callback' => array( $this, 'can_edit' ),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/woocommerce/subscriptions/bulk',
			array(
				'methods' => 'POST',
				'callback' => array( $this, 'bulk_action' ),
				'permission_callback' => array( $this, 'can_edit' ),
				'args' => array(
					'ids' => array(
						'required' => true,
						'type' => 'array',
						'items' => array( 'type' => 'integer' ),
					),
					'action' => array(
						'required' => true,
						'type' => 'string',
						'enum' => self::ACTIONS,
					),
				),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/woocommerce/subscriptions/(?P<id>\d+)/context',
			array(
				'methods' => 'GET',
				'callback' => array( $this, 'get_context' ),
				'permission_callback' => array( $this, 'can_edit' ),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/woocommerce/subscriptions/(?P<id>\d+)/action',
			array(
				'methods' => 'POST',
				'callback' => array( $this, 'run_subscription_action' ),
				'permission_callback' => array( $this, 'can_edit' ),
				'args' => array(
					'action' => array(
						'required' => true,
						'type' => 'string',
						'sanitize_callback' => 'sanitize_key',
					),
				),
			)
		);

		$this->register_edit_routes();
	}


	/**
	 * Register the routes that change one subscription: its schedule and its payment method.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_edit_routes() {
		register_rest_route(
			self::REST_NAMESPACE,
			'/woocommerce/subscriptions/(?P<id>\d+)/schedule',
			array(
				'methods' => 'POST',
				'callback' => array( $this, 'update_schedule' ),
				'permission_callback' => array( $this, 'can_edit' ),
				'args' => array(
					'billing_period' => array(
						'type' => 'string',
						'sanitize_callback' => 'sanitize_key',
					),
					'billing_interval' => array(
						'type' => 'integer',
						'sanitize_callback' => 'absint',
					),
					'dates' => array(
						'type' => 'object',
					),
				),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/woocommerce/subscriptions/(?P<id>\d+)/payment',
			array(
				'methods' => 'POST',
				'callback' => array( $this, 'update_payment_method' ),
				'permission_callback' => array( $this, 'can_edit' ),
				'args' => array(
					'method' => array(
						'required' => true,
						'type' => 'string',
						'sanitize_callback' => 'sanitize_text_field',
					),
					'meta' => array(
						'type' => 'object',
					),
				),
			)
		);
	}


	/**
	 * Change the billing period and the dates of a subscription, with the rules of the plugin's edit
	 * screen: only the dates it lets change now, and none but the start in the past.
	 *
	 * Dates come in UTC as `Y-m-d H:i:s`, the format `update_dates()` takes; an empty one deletes the
	 * date. `update_dates()` checks their order (trial before the next payment, the end after it…)
	 * and its message is the answer when they are out of order.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function update_schedule( WP_REST_Request $request ) {
		$subscription = $this->get_subscription( $request );

		if ( is_wp_error( $subscription ) ) {
			return $subscription;
		}

		if ( ! current_user_can( 'edit_post', $subscription->get_id() ) ) {
			return new WP_Error( 'forbidden', __( 'You are not allowed to change this subscription.', 'flexify-dashboard' ), array( 'status' => 403 ) );
		}

		$period = (string) $request->get_param( 'billing_period' );
		$interval = (int) $request->get_param( 'billing_interval' );

		if ( '' !== $period && ! array_key_exists( $period, wcs_get_subscription_period_strings() ) ) {
			return new WP_Error( 'invalid_period', __( 'Invalid billing period.', 'flexify-dashboard' ), array( 'status' => 400 ) );
		}

		if ( $interval && ! array_key_exists( $interval, wcs_get_subscription_period_interval_strings() ) ) {
			return new WP_Error( 'invalid_interval', __( 'Invalid billing interval.', 'flexify-dashboard' ), array( 'status' => 400 ) );
		}

		$dates = array();
		$deleted = array();
		$requested = (array) $request->get_param( 'dates' );

		foreach ( array( 'start', 'trial_end', 'next_payment', 'end' ) as $type ) {
			if ( ! array_key_exists( $type, $requested ) ) {
				continue;
			}

			$value = trim( (string) $requested[ $type ] );
			$current = $subscription->get_date( $type );

			if ( $value === (string) $current || ( '' === $value && ! $current ) ) {
				continue;
			}

			if ( ! $subscription->can_date_be_updated( $type ) ) {
				/* translators: %s: date type, e.g. next_payment */
				return new WP_Error( 'date_locked', sprintf( __( 'The %s date of this subscription cannot be changed now.', 'flexify-dashboard' ), $type ), array( 'status' => 400 ) );
			}

			if ( '' === $value ) {
				if ( 'start' === $type ) {
					return new WP_Error( 'date_required', __( 'A subscription needs a start date.', 'flexify-dashboard' ), array( 'status' => 400 ) );
				}

				$deleted[] = $type;
				continue;
			}

			$time = strtotime( $value . ' UTC' );

			if ( ! preg_match( '/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/', $value ) || ! $time ) {
				return new WP_Error( 'invalid_date', __( 'Dates must be in the Y-m-d H:i:s format, in UTC.', 'flexify-dashboard' ), array( 'status' => 400 ) );
			}

			// The plugin's edit screen asks for an hour ahead, so a renewal is never scheduled into the past.
			if ( 'start' !== $type && $time < time() + HOUR_IN_SECONDS ) {
				return new WP_Error( 'date_too_soon', __( 'Dates other than the start must be at least an hour from now.', 'flexify-dashboard' ), array( 'status' => 400 ) );
			}

			$dates[ $type ] = $value;
		}

		try {
			if ( '' !== $period ) {
				$subscription->set_billing_period( $period );
			}

			if ( $interval ) {
				$subscription->set_billing_interval( $interval );
			}

			$subscription->save();

			if ( $dates ) {
				$subscription->update_dates( $dates, 'gmt' );
			}

			foreach ( $deleted as $type ) {
				$subscription->delete_date( $type );
			}
		} catch ( Exception $e ) {
			return new WP_Error( 'invalid_schedule', $e->getMessage(), array( 'status' => 400 ) );
		}

		return new WP_REST_Response( $this->prepare_row( wcs_get_subscription( $subscription->get_id() ) ), 200 );
	}


	/**
	 * The payment methods an admin can move a subscription to, with the fields each one keeps for it
	 * (a customer or card token), as the plugin's edit screen offers them.
	 *
	 * @since 2.1.0
	 * @param WC_Subscription $subscription Subscription.
	 * @return array
	 */
	private function get_payment_methods( WC_Subscription $subscription ) {
		if ( ! class_exists( 'WCS_Change_Payment_Method_Admin' ) ) {
			return array();
		}

		$meta = (array) apply_filters( 'woocommerce_subscription_payment_meta', array(), $subscription ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound
		$methods = array();

		foreach ( \WCS_Change_Payment_Method_Admin::get_valid_payment_methods( $subscription ) as $id => $title ) {
			$fields = array();

			foreach ( (array) ( $meta[ $id ] ?? array() ) as $table => $entries ) {
				foreach ( (array) $entries as $key => $entry ) {
					$fields[] = array(
						'table' => (string) $table,
						'key' => (string) $key,
						'label' => ! empty( $entry['label'] ) ? (string) $entry['label'] : (string) $key,
						'value' => isset( $entry['value'] ) ? (string) $entry['value'] : '',
						'disabled' => ! empty( $entry['disabled'] ),
					);
				}
			}

			$methods[] = array(
				'id' => (string) $id,
				'title' => wp_strip_all_tags( (string) $title ),
				'fields' => $fields,
			);
		}

		return $methods;
	}


	/**
	 * Move a subscription to another payment method, the way the plugin's edit screen does: only to a
	 * method that allows it, telling the old gateway first, and turning automatic renewals on when it
	 * leaves manual renewal for a gateway that renews.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function update_payment_method( WP_REST_Request $request ) {
		$subscription = $this->get_subscription( $request );

		if ( is_wp_error( $subscription ) ) {
			return $subscription;
		}

		if ( ! current_user_can( 'edit_post', $subscription->get_id() ) ) {
			return new WP_Error( 'forbidden', __( 'You are not allowed to change this subscription.', 'flexify-dashboard' ), array( 'status' => 403 ) );
		}

		$method = (string) $request->get_param( 'method' );
		$valid = class_exists( 'WCS_Change_Payment_Method_Admin' ) ? \WCS_Change_Payment_Method_Admin::get_valid_payment_methods( $subscription ) : array();

		if ( ! isset( $valid[ $method ] ) ) {
			return new WP_Error( 'invalid_payment_method', __( 'This payment method cannot be used for this subscription.', 'flexify-dashboard' ), array( 'status' => 400 ) );
		}

		$gateways = WC()->payment_gateways->payment_gateways();
		$gateway = 'manual' !== $method && isset( $gateways[ $method ] ) ? $gateways[ $method ] : '';
		$sent = (array) $request->get_param( 'meta' );
		$meta = (array) apply_filters( 'woocommerce_subscription_payment_meta', array(), $subscription ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound
		$meta = isset( $meta[ $method ] ) && is_array( $meta[ $method ] ) ? $meta[ $method ] : array();

		// Only the fields the gateway declares, as the edit screen reads them from the form.
		foreach ( $meta as $table => $entries ) {
			foreach ( (array) $entries as $key => $entry ) {
				$meta[ $table ][ $key ]['value'] = isset( $sent[ $table ][ $key ] ) ? wc_clean( wp_unslash( (string) $sent[ $table ][ $key ] ) ) : '';
			}
		}

		try {
			if ( ! $subscription->is_manual() && ( '' === $gateway || $subscription->get_payment_method() !== $gateway->id ) ) {
				$status = apply_filters( 'wcs_gateway_status_payment_changed', 'cancelled', $subscription, $gateway ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound
				$handler = \WC_Subscriptions_Core_Plugin::instance()->get_gateways_handler_class();

				$handler::trigger_gateway_status_updated_hook( $subscription, $status );
			}

			if ( ! $subscription->is_manual() || 'manual' !== $method ) {
				if ( $gateway && $subscription->get_requires_manual_renewal() && ! wcs_is_manual_renewal_required() && $gateway->supports( 'subscriptions' ) ) {
					$subscription->set_requires_manual_renewal( false );
					$subscription->add_order_note(
						/* translators: %s: payment gateway title */
						sprintf( __( 'Admin turned on automatic renewals by changing payment method to "%s" in the dashboard.', 'flexify-dashboard' ), $gateway->get_title() ),
						false,
						true
					);
				}

				$subscription->set_payment_method( $gateway, $meta );
				$subscription->save();
			}
		} catch ( Exception $e ) {
			return new WP_Error( 'payment_method_failed', $e->getMessage(), array( 'status' => 400 ) );
		}

		return new WP_REST_Response( $this->prepare_row( wcs_get_subscription( $subscription->get_id() ) ), 200 );
	}


	/**
	 * A subscription by the id in the route, or the error to answer with.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WC_Subscription|WP_Error
	 */
	private function get_subscription( WP_REST_Request $request ) {
		$subscription = wcs_get_subscription( (int) $request->get_param( 'id' ) );

		if ( ! $subscription instanceof WC_Subscription ) {
			return new WP_Error( 'invalid_subscription', __( 'Invalid subscription.', 'flexify-dashboard' ), array( 'status' => 404 ) );
		}

		return $subscription;
	}


	/**
	 * What the subscription screen needs beyond `wc/v3/subscriptions/{id}`: the row of the list (its
	 * actions included), the actions of the plugin and of extensions, the related orders with what
	 * each one is to the subscription, the payment counts and retries, and the gift recipient.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_context( WP_REST_Request $request ) {
		$subscription = $this->get_subscription( $request );

		if ( is_wp_error( $subscription ) ) {
			return $subscription;
		}

		$editable_dates = array();

		foreach ( array( 'start', 'trial_end', 'next_payment', 'end' ) as $type ) {
			$editable_dates[ $type ] = (bool) $subscription->can_date_be_updated( $type );
		}

		return new WP_REST_Response(
			array(
				'row' => $this->prepare_row( $subscription ),
				'order_actions' => $this->get_order_actions( $subscription ),
				'related_orders' => $this->get_related_orders( $subscription ),
				'payment_methods' => $this->get_payment_methods( $subscription ),
				'editable_dates' => $editable_dates,
				'payment' => array(
					'count' => (int) $subscription->get_payment_count(),
					'failed' => (int) $subscription->get_failed_payment_count(),
					'suspensions' => (int) $subscription->get_suspension_count(),
					'supports' => $this->get_payment_support( $subscription ),
					'change_url' => $subscription->get_change_payment_method_url(),
					'retries' => $this->get_retries( $subscription ),
				),
				'recipient' => $this->get_recipient( $subscription ),
				'customer' => array(
					'avatar' => $subscription->get_customer_id() ? get_avatar_url( $subscription->get_customer_id(), array( 'size' => 96 ) ) : '',
					'profile_url' => $subscription->get_customer_id() ? admin_url( 'admin.php?page=wc-admin&path=/customers#/user/' . $subscription->get_customer_id() ) : '',
				),
				'classic_url' => $this->get_classic_url( $subscription ),
			),
			200
		);
	}


	/**
	 * The plugin's own edit screen for a subscription.
	 *
	 * @since 2.1.0
	 * @param WC_Subscription $subscription Subscription.
	 * @return string
	 */
	private function get_classic_url( WC_Subscription $subscription ) {
		return add_query_arg( 'fd_classic', '1', $subscription->get_edit_order_url() );
	}


	/**
	 * The actions of the subscription's "Actions" menu, as the plugin's edit screen builds it: its own
	 * (process a renewal, create a pending renewal or parent order, send a reminder) and those other
	 * extensions add for a subscription. WooCommerce's "send order details" are for orders, not here.
	 *
	 * @since 2.1.0
	 * @param WC_Subscription $subscription Subscription.
	 * @return array List of value/label pairs.
	 */
	private function get_order_actions( WC_Subscription $subscription ) {
		global $theorder;

		$previous = $theorder;
		$theorder = $subscription; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- the filter's callbacks read it, as on the edit screen.

		$actions = (array) apply_filters( 'woocommerce_order_actions', array(), $subscription ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound

		$theorder = $previous; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited

		unset( $actions['send_order_details'], $actions['send_order_details_admin'], $actions['regenerate_download_permissions'] );

		$list = array();

		foreach ( $actions as $value => $label ) {
			$list[] = array(
				'value' => sanitize_key( $value ),
				'label' => wp_strip_all_tags( html_entity_decode( (string) $label, ENT_QUOTES, 'UTF-8' ) ),
			);
		}

		return $list;
	}


	/**
	 * Orders of the subscription, newest first, each with what it is to it.
	 *
	 * @since 2.1.0
	 * @param WC_Subscription $subscription Subscription.
	 * @return array
	 */
	private function get_related_orders( WC_Subscription $subscription ) {
		$orders = array();

		foreach ( array( 'parent', 'renewal', 'switch', 'resubscribe' ) as $type ) {
			foreach ( $subscription->get_related_orders( 'ids', $type ) as $order_id ) {
				$order = wc_get_order( $order_id );

				if ( ! $order || $order instanceof WC_Subscription ) {
					continue;
				}

				$created = $order->get_date_created();

				$orders[] = array(
					'id' => $order->get_id(),
					'number' => (string) $order->get_order_number(),
					'relation' => $type,
					'status' => $order->get_status(),
					'status_label' => wc_get_order_status_name( $order->get_status() ),
					'total' => (string) $order->get_total(),
					'currency' => $order->get_currency(),
					'date' => $created ? $created->date( 'c' ) : '',
				);
			}
		}

		usort(
			$orders,
			static function ( $a, $b ) {
				return strcmp( $b['date'], $a['date'] );
			}
		);

		return $orders;
	}


	/**
	 * Gateway features the subscription's payment method supports (all of them, when it is manual).
	 *
	 * @since 2.1.0
	 * @param WC_Subscription $subscription Subscription.
	 * @return string[]
	 */
	private function get_payment_support( WC_Subscription $subscription ) {
		// A manual subscription "supports" everything, scheduling by the gateway included, which it never does.
		$features = $subscription->is_manual() ? array_diff( Subscriptions::GATEWAY_FEATURES, array( 'gateway_scheduled_payments' ) ) : Subscriptions::GATEWAY_FEATURES;

		return array_values( array_filter( $features, array( $subscription, 'payment_method_supports' ) ) );
	}


	/**
	 * Automatic retries of the last renewal order's payment, when the plugin retries failed payments.
	 *
	 * @since 2.1.0
	 * @param WC_Subscription $subscription Subscription.
	 * @return array
	 */
	private function get_retries( WC_Subscription $subscription ) {
		if ( ! class_exists( 'WCS_Retry_Manager' ) || ! \WCS_Retry_Manager::is_retry_enabled() ) {
			return array();
		}

		$last = $subscription->get_last_order( 'ids', 'renewal' );

		if ( ! $last ) {
			return array();
		}

		$retries = array();

		foreach ( (array) \WCS_Retry_Manager::store()->get_retries_for_order( $last ) as $retry ) {
			$retries[] = array(
				'id' => (int) $retry->get_id(),
				'order_id' => (int) $retry->get_order_id(),
				'status' => (string) $retry->get_status(),
				'date' => gmdate( 'Y-m-d\TH:i:s\Z', (int) $retry->get_time() ),
			);
		}

		return $retries;
	}


	/**
	 * Who received the subscription as a gift, when it was one.
	 *
	 * @since 2.1.0
	 * @param WC_Subscription $subscription Subscription.
	 * @return array|null
	 */
	private function get_recipient( WC_Subscription $subscription ) {
		$user_id = (int) $subscription->get_meta( '_recipient_user' );

		if ( ! $user_id ) {
			return null;
		}

		$user = get_userdata( $user_id );

		return array(
			'id' => $user_id,
			'name' => $user ? $user->display_name : '',
			'email' => $user ? $user->user_email : '',
		);
	}


	/**
	 * Run one of the actions of the subscription's "Actions" menu, the way its edit screen runs them,
	 * and answer with what came of it: the messages the plugin left for the admin, and the orders
	 * created on the way (a renewal, a parent order).
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function run_subscription_action( WP_REST_Request $request ) {
		$subscription = $this->get_subscription( $request );

		if ( is_wp_error( $subscription ) ) {
			return $subscription;
		}

		$action = (string) $request->get_param( 'action' );

		if ( ! current_user_can( 'edit_post', $subscription->get_id() ) ) {
			return new WP_Error( 'forbidden', __( 'You are not allowed to change this subscription.', 'flexify-dashboard' ), array( 'status' => 403 ) );
		}

		if ( ! in_array( $action, wp_list_pluck( $this->get_order_actions( $subscription ), 'value' ), true ) ) {
			return new WP_Error( 'invalid_action', __( 'This action is not available for this subscription.', 'flexify-dashboard' ), array( 'status' => 400 ) );
		}

		$orders_before = $subscription->get_related_orders( 'ids', 'any' );
		$notices_key = '_wcs_admin_notices_' . get_current_user_id();
		$notices_before = get_transient( $notices_key );

		try {
			do_action( 'woocommerce_order_action_' . $action, $subscription ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.DynamicHooknameFound
		} catch ( Exception $e ) {
			return new WP_Error( 'subscription_action_failed', $e->getMessage(), array( 'status' => 400 ) );
		}

		// The plugin leaves its messages for the next admin page; this answer is where they belong.
		$messages = $this->take_new_notices( $notices_key, $notices_before );
		$subscription = wcs_get_subscription( $subscription->get_id() );
		$created = array_values( array_diff( $subscription->get_related_orders( 'ids', 'any' ), $orders_before ) );

		return new WP_REST_Response(
			array(
				'messages' => $messages,
				'orders' => array_map( 'intval', $created ),
				'status' => $subscription->get_status(),
			),
			200
		);
	}


	/**
	 * The admin notices the plugin queued since `$before`, removed from its queue.
	 *
	 * @since 2.1.0
	 * @param string $key Transient of the user's notices.
	 * @param mixed $before The transient before the action ran.
	 * @return array List of type/text pairs.
	 */
	private function take_new_notices( $key, $before ) {
		$after = get_transient( $key );
		$before = is_array( $before ) ? $before : array();
		$messages = array();

		if ( ! is_array( $after ) ) {
			return $messages;
		}

		foreach ( $after as $type => $notices ) {
			$known = isset( $before[ $type ] ) ? count( (array) $before[ $type ] ) : 0;

			foreach ( array_slice( (array) $notices, $known ) as $notice ) {
				$messages[] = array(
					'type' => 'error' === $type ? 'error' : 'success',
					'text' => trim( wp_strip_all_tags( html_entity_decode( (string) ( $notice['message'] ?? '' ), ENT_QUOTES, 'UTF-8' ) ) ),
				);
			}
		}

		$before ? set_transient( $key, $before, HOUR_IN_SECONDS ) : delete_transient( $key );

		return $messages;
	}


	/**
	 * Permission callback: subscriptions are an order type, edited with the order capabilities.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return bool|WP_Error
	 */
	public function can_edit( WP_REST_Request $request ) {
		return RestPermissionChecker::check_permissions( $request, 'edit_shop_orders' );
	}


	/**
	 * List subscriptions.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response
	 */
	public function get_items( WP_REST_Request $request ) {
		$per_page = max( 1, min( 100, (int) $request->get_param( 'per_page' ) ) );
		$page = max( 1, (int) $request->get_param( 'page' ) );
		$args = $this->get_query_args( $request );

		if ( null === $args ) {
			return $this->paged_response( array(), 0, $per_page );
		}

		$result = wc_get_orders(
			array_merge(
				$args,
				array(
					'limit' => $per_page,
					'page' => $page,
					'paginate' => true,
				)
			)
		);

		$items = array();

		foreach ( $result->orders as $subscription ) {
			if ( $subscription instanceof WC_Subscription ) {
				$items[] = $this->prepare_row( $subscription );
			}
		}

		return $this->paged_response( $items, (int) $result->total, $per_page );
	}


	/**
	 * Build the order query of the list from the request.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return array|null Query arguments, or null when a filter already rules every subscription out.
	 */
	private function get_query_args( WP_REST_Request $request ) {
		$args = array(
			'type' => 'shop_subscription',
			'status' => $this->get_query_statuses( (string) $request->get_param( 'status' ) ),
		);

		$meta_query = array();
		$ids = null;

		$search = trim( (string) $request->get_param( 'search' ) );

		if ( '' !== $search ) {
			// The plugin's own search: the subscription number, the order key and the addresses.
			$ids = array_map( 'absint', (array) wcs_subscription_search( $search ) );
		}

		$product = (int) $request->get_param( 'product' );

		if ( $product > 0 ) {
			$for_product = array_map( 'absint', (array) wcs_get_subscriptions_for_product( $product ) );
			$ids = null === $ids ? $for_product : array_values( array_intersect( $ids, $for_product ) );
		}

		$order_id = (int) $request->get_param( 'order_id' );

		if ( $order_id > 0 ) {
			$for_order = array_map( 'absint', array_keys( (array) wcs_get_subscriptions_for_order( $order_id, array( 'order_type' => 'any' ) ) ) );
			$ids = null === $ids ? $for_order : array_values( array_intersect( $ids, $for_order ) );
		}

		if ( null !== $ids ) {
			if ( empty( $ids ) ) {
				return null;
			}

			$args[ WooCommerce::is_hpos_enabled() ? 'id' : 'post__in' ] = $ids;
		}

		$customer = (int) $request->get_param( 'customer' );

		if ( $customer > 0 ) {
			$args['customer_id'] = $customer;
		}

		$payment_method = (string) $request->get_param( 'payment_method' );

		if ( 'manual' === $payment_method ) {
			$meta_query[] = array(
				'key' => '_requires_manual_renewal',
				'value' => 'true',
			);
		} elseif ( '' !== $payment_method ) {
			$args['payment_method'] = $payment_method;
		}

		$gifted = (string) $request->get_param( 'gifted' );

		if ( '' !== $gifted ) {
			$meta_query[] = array(
				'key' => '_recipient_user',
				'compare' => 'yes' === $gifted ? 'EXISTS' : 'NOT EXISTS',
			);
		}

		$after = $this->parse_day( (string) $request->get_param( 'next_payment_after' ) );
		$before = $this->parse_day( (string) $request->get_param( 'next_payment_before' ) );

		if ( $after || $before ) {
			$meta_query[] = array(
				'key' => '_schedule_next_payment',
				'value' => array( $after ? $after . ' 00:00:00' : '1970-01-01 00:00:00', $before ? $before . ' 23:59:59' : '9999-12-31 23:59:59' ),
				'compare' => 'BETWEEN',
				'type' => 'DATETIME',
			);
		}

		$orderby = (string) $request->get_param( 'orderby' );
		$order = 'asc' === $request->get_param( 'order' ) ? 'ASC' : 'DESC';

		if ( isset( self::DATE_ORDERBY[ $orderby ] ) ) {
			// A named clause, so the order can follow it; a subscription without the date ("0") sorts first.
			$meta_query['fd_sort'] = array(
				'key' => self::DATE_ORDERBY[ $orderby ],
				'compare' => 'EXISTS',
			);
			$args['orderby'] = array( 'fd_sort' => $order, 'ID' => $order );
		} else {
			$args['orderby'] = 'id' === $orderby ? 'ID' : 'date';
			$args['order'] = $order;
		}

		if ( ! empty( $meta_query ) ) {
			$args['meta_query'] = $meta_query; // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query
		}

		return $args;
	}


	/**
	 * The statuses a status filter stands for, with the prefix WooCommerce stores them with.
	 *
	 * @since 2.1.0
	 * @param string $status `any`, `trash` or a subscription status.
	 * @return string[]
	 */
	private function get_query_statuses( $status ) {
		$statuses = array_keys( wcs_get_subscription_statuses() );

		if ( 'trash' === $status ) {
			return array( 'trash' );
		}

		if ( '' !== $status && 'any' !== $status && in_array( 'wc-' . $status, $statuses, true ) ) {
			return array( 'wc-' . $status );
		}

		return $statuses;
	}


	/**
	 * A `Y-m-d` day, or an empty string for anything else.
	 *
	 * @since 2.1.0
	 * @param string $value Value.
	 * @return string
	 */
	private function parse_day( $value ) {
		return preg_match( '/^\d{4}-\d{2}-\d{2}$/', $value ) ? $value : '';
	}


	/**
	 * A list response with the WordPress pagination headers.
	 *
	 * @since 2.1.0
	 * @param array $items Rows.
	 * @param int $total Matching subscriptions.
	 * @param int $per_page Rows per page.
	 * @return WP_REST_Response
	 */
	private function paged_response( array $items, $total, $per_page ) {
		$response = new WP_REST_Response( $items, 200 );
		$response->header( 'X-WP-Total', (string) $total );
		$response->header( 'X-WP-TotalPages', (string) ( $total > 0 ? (int) ceil( $total / $per_page ) : 0 ) );

		return $response;
	}


	/**
	 * One row of the list: what the columns and the row's actions need, and nothing else.
	 *
	 * @since 2.1.0
	 * @param WC_Subscription $subscription Subscription.
	 * @return array
	 */
	public function prepare_row( WC_Subscription $subscription ) {
		$items = array();

		foreach ( $subscription->get_items() as $item ) {
			$items[] = array(
				'name' => wp_strip_all_tags( $item->get_name() ),
				'quantity' => (int) $item->get_quantity(),
				'product_id' => (int) $item->get_product_id(),
			);
		}

		$next_payment = $subscription->get_time( 'next_payment' );

		return array(
			'id' => $subscription->get_id(),
			'number' => (string) $subscription->get_order_number(),
			'status' => $subscription->get_status(),
			'customer' => $this->get_customer( $subscription ),
			'items' => $items,
			'total' => (string) $subscription->get_total(),
			'currency' => $subscription->get_currency(),
			// The plugin's own sentence ("R$ 49,90 / month", "every 2 weeks"), translated as it translates it.
			'recurring' => trim( wp_strip_all_tags( html_entity_decode( $subscription->get_formatted_order_total(), ENT_QUOTES, 'UTF-8' ) ) ),
			'billing_period' => $subscription->get_billing_period(),
			'billing_interval' => (int) $subscription->get_billing_interval(),
			'dates' => array(
				'start' => $this->get_date( $subscription, 'start' ),
				'trial_end' => $this->get_date( $subscription, 'trial_end' ),
				'next_payment' => $this->get_date( $subscription, 'next_payment' ),
				'last_payment' => $this->get_date( $subscription, 'last_order_date_created' ),
				'end' => $this->get_date( $subscription, 'end' ),
			),
			'overdue' => $next_payment > 0 && $next_payment < time() && $subscription->has_status( 'active' ),
			'orders' => count( $subscription->get_related_orders( 'ids' ) ),
			'payment_method' => $subscription->get_payment_method(),
			'payment_method_title' => wp_strip_all_tags( (string) $subscription->get_payment_method_to_display( 'admin' ) ),
			'manual' => $subscription->is_manual(),
			'actions' => $this->get_actions( $subscription ),
		);
	}


	/**
	 * A date of the subscription in ISO 8601 UTC, or an empty string when it has none.
	 *
	 * @since 2.1.0
	 * @param WC_Subscription $subscription Subscription.
	 * @param string $type Date type.
	 * @return string
	 */
	private function get_date( WC_Subscription $subscription, $type ) {
		$time = $subscription->get_time( $type );

		return $time > 0 ? gmdate( 'Y-m-d\TH:i:s\Z', $time ) : '';
	}


	/**
	 * Who the subscription is for: the account, or the billing name when the account is gone.
	 *
	 * @since 2.1.0
	 * @param WC_Subscription $subscription Subscription.
	 * @return array
	 */
	private function get_customer( WC_Subscription $subscription ) {
		$name = trim( $subscription->get_formatted_billing_full_name() );
		$user = $subscription->get_user();

		if ( '' === $name && $user ) {
			$name = $user->display_name;
		}

		return array(
			'id' => (int) $subscription->get_customer_id(),
			'name' => $name,
			'email' => (string) $subscription->get_billing_email(),
		);
	}


	/**
	 * The actions the list offers for a subscription, in the order the plugin's list shows them.
	 *
	 * @since 2.1.0
	 * @param WC_Subscription $subscription Subscription.
	 * @return string[]
	 */
	private function get_actions( WC_Subscription $subscription ) {
		$id = $subscription->get_id();

		if ( $subscription->has_status( 'trash' ) ) {
			return current_user_can( 'delete_post', $id ) ? array( 'untrash', 'delete' ) : array();
		}

		$actions = array();

		if ( $subscription->can_be_updated_to( 'active' ) && ! $subscription->has_status( 'pending' ) ) {
			$actions[] = 'active';
		}

		if ( $subscription->can_be_updated_to( 'on-hold' ) ) {
			$actions[] = 'on-hold';
		}

		if ( $subscription->can_be_updated_to( 'pending-cancel' ) && ! $subscription->has_status( 'pending-cancel' ) ) {
			$actions[] = 'cancel';
		}

		if ( $subscription->can_be_updated_to( 'cancelled' ) ) {
			$actions[] = 'cancel-now';
		}

		// The plugin's list offers the bin only once a subscription has stopped renewing.
		if ( current_user_can( 'delete_post', $id ) && $subscription->has_status( array( 'cancelled', 'pending-cancel', 'expired', 'switched', 'on-hold' ) ) ) {
			$actions[] = 'trash';
		}

		return $actions;
	}


	/**
	 * Subscriptions per status, and the total of those not in the bin.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response
	 */
	public function get_summary() {
		$counts = (array) WC_Data_Store::load( 'subscription' )->get_subscriptions_count_by_status();
		$summary = array( 'any' => 0 );

		foreach ( array_keys( wcs_get_subscription_statuses() ) as $status ) {
			$count = isset( $counts[ $status ] ) ? (int) $counts[ $status ] : 0;
			$summary[ substr( $status, 3 ) ] = $count;
			$summary['any'] += $count;
		}

		$summary['trash'] = isset( $counts['trash'] ) ? (int) $counts['trash'] : 0;

		return new WP_REST_Response( $summary, 200 );
	}


	/**
	 * Change, bin, restore or delete subscriptions, one at a time, reporting each one that failed.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function bulk_action( WP_REST_Request $request ) {
		$ids = array_slice( array_unique( array_filter( array_map( 'absint', (array) $request->get_param( 'ids' ) ) ) ), 0, self::BULK_LIMIT );
		$action = (string) $request->get_param( 'action' );

		if ( empty( $ids ) ) {
			return new WP_Error( 'no_subscriptions', __( 'No subscriptions selected.', 'flexify-dashboard' ), array( 'status' => 400 ) );
		}

		$updated = array();
		$failed = array();

		foreach ( $ids as $id ) {
			$result = $this->apply_action( $id, $action );

			if ( is_wp_error( $result ) ) {
				$failed[] = array(
					'id' => $id,
					'message' => $result->get_error_message(),
				);
				continue;
			}

			$updated[] = $id;
		}

		return new WP_REST_Response(
			array(
				'updated' => $updated,
				'failed' => $failed,
			),
			200
		);
	}


	/**
	 * Apply one action to one subscription, as the plugin's bulk actions do.
	 *
	 * @since 2.1.0
	 * @param int $id Subscription id.
	 * @param string $action Action.
	 * @return true|WP_Error
	 */
	private function apply_action( $id, $action ) {
		$subscription = wcs_get_subscription( $id );

		if ( ! $subscription instanceof WC_Subscription ) {
			return new WP_Error( 'invalid_subscription', __( 'Invalid subscription.', 'flexify-dashboard' ) );
		}

		$capability = in_array( $action, array( 'trash', 'untrash', 'delete' ), true ) ? 'delete_post' : 'edit_post';

		if ( ! current_user_can( $capability, $id ) ) {
			return new WP_Error( 'forbidden', __( 'You are not allowed to change this subscription.', 'flexify-dashboard' ) );
		}

		if ( ! in_array( $action, $this->get_actions( $subscription ), true ) ) {
			return new WP_Error( 'invalid_transition', __( 'This subscription cannot be changed that way.', 'flexify-dashboard' ) );
		}

		$note = _x( 'Subscription status changed by bulk edit:', 'Used in order note. Reason why status changed.', 'woocommerce-subscriptions' ); // phpcs:ignore WordPress.WP.I18n.TextDomainMismatch

		try {
			switch ( $action ) {
				case 'active':
				case 'on-hold':
					$subscription->update_status( $action, $note, true );
					do_action( 'woocommerce_admin_changed_subscription_to_' . $action, $id ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.DynamicHooknameFound
					break;

				case 'cancel':
					// Until the end of what was paid for: the plugin's "Cancel".
					$subscription->maybe_cancel( $note, true );
					do_action( 'woocommerce_admin_changed_subscription_to_cancelled', $id ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound
					break;

				case 'cancel-now':
					$subscription->update_status( 'cancelled', $note, true );
					do_action( 'woocommerce_admin_changed_subscription_to_cancelled', $id ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound
					break;

				case 'trash':
					$subscription->delete( false );
					break;

				case 'untrash':
					$data_store = WC_Data_Store::load( 'subscription' );

					if ( $data_store->has_callable( 'untrash_order' ) ) {
						$data_store->untrash_order( $subscription );
					} else {
						wp_untrash_post( $id );
					}
					break;

				case 'delete':
					$subscription->delete( true );
					break;
			}
		} catch ( Exception $e ) {
			return new WP_Error( 'subscription_update_failed', $e->getMessage() );
		}

		return true;
	}
}
