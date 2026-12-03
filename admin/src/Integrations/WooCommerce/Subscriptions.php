<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\WooCommerce;

defined('ABSPATH') || exit;

/**
 * Class Subscriptions
 *
 * What the store screens need to know about WooCommerce Subscriptions: whether it is there, which of
 * its modules are on, the statuses and billing periods it speaks, what each payment gateway lets an
 * admin do to a subscription, and whether this site is a copy of the live store.
 *
 * Every call into the plugin's own classes goes through here, so a release that renames one breaks
 * a single file and the screens fall back to the classic ones instead of a fatal error.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\WooCommerce
 * @author MeuMouse.com
 */
class Subscriptions {

	/**
	 * Gateway features that change what the subscription screens offer.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const GATEWAY_FEATURES = array(
		'subscriptions',
		'subscription_cancellation',
		'subscription_suspension',
		'subscription_reactivation',
		'subscription_amount_changes',
		'subscription_date_changes',
		'subscription_payment_method_change_admin',
		'gateway_scheduled_payments',
	);


	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_filter( 'flexify-dashboard/woocommerce/page-enabled', array( $this, 'filter_page_enabled' ), 5, 2 );
		add_filter( 'flexify-dashboard/woocommerce/js-data', array( $this, 'add_js_data' ) );
		add_filter( 'flexify-dashboard/woocommerce/settings-drawn-types', array( $this, 'add_drawn_types' ) );
		add_filter( 'flexify-dashboard/woocommerce/settings-save-fields', array( $this, 'add_settings_nonce' ), 10, 2 );
	}


	/**
	 * The plugin saves its settings tab only when the form carries the nonce its page prints
	 * (`WC_Subscriptions_Admin::update_subscription_settings()`); without it WooCommerce still says
	 * "saved" and nothing is. The panel's save has checked its own nonce and capability already.
	 *
	 * @since 2.1.0
	 * @param array $post Fields of the save.
	 * @param string $tab Tab id.
	 * @return array
	 */
	public function add_settings_nonce( $post, $tab ) {
		if ( 'subscriptions' === $tab && self::is_active() ) {
			$post['_wcsnonce'] = wp_create_nonce( 'wcs_subscription_settings' );
		}

		return $post;
	}


	/**
	 * Field types of the plugin's settings the panel draws (the web cron address).
	 *
	 * @since 2.1.0
	 * @param string[] $types Field types.
	 * @return string[]
	 */
	public function add_drawn_types( $types ) {
		if ( self::is_active() ) {
			$types[] = 'wcs_external_trigger_url';
		}

		return $types;
	}


	/**
	 * Whether WooCommerce Subscriptions is active and loaded.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	public static function is_active() {
		return WooCommerce::is_active() && class_exists( 'WC_Subscriptions' ) && function_exists( 'wcs_get_subscription' );
	}


	/**
	 * The subscriptions screen exists only with the plugin that owns the data.
	 *
	 * @since 2.1.0
	 * @param bool $enabled Whether the page is enabled.
	 * @param string $page Page key.
	 * @return bool
	 */
	public function filter_page_enabled( $enabled, $page ) {
		if ( 'subscriptions' === $page && ! self::is_active() ) {
			return false;
		}

		return $enabled;
	}


	/**
	 * Add the subscriptions block to the store data.
	 *
	 * @since 2.1.0
	 * @param array $data Store data.
	 * @return array
	 */
	public function add_js_data( $data ) {
		if ( ! is_array( $data ) || empty( $data['active'] ) || ! self::is_active() ) {
			return $data;
		}

		$data['subscriptions'] = self::get_js_data();
		$data['urls']['subscriptions'] = self::get_list_url();
		$data['urls']['classic_subscriptions'] = self::get_list_url( true );

		return $data;
	}


	/**
	 * The subscriptions list, where the native screen lives for the current order storage.
	 *
	 * @since 2.1.0
	 * @param bool $classic Whether to ask for the native screen.
	 * @return string
	 */
	public static function get_list_url( $classic = false ) {
		$url = WooCommerce::is_hpos_enabled()
			? admin_url( 'admin.php?page=wc-orders--shop_subscription' )
			: admin_url( 'edit.php?post_type=shop_subscription' );

		return $classic ? add_query_arg( 'fd_classic', '1', $url ) : $url;
	}


	/**
	 * What the subscription screens read when they start.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	public static function get_js_data() {
		return array(
			'version' => isset( \WC_Subscriptions::$version ) ? (string) \WC_Subscriptions::$version : '',
			'statuses' => self::get_statuses(),
			'periods' => self::get_periods(),
			'intervals' => self::get_intervals(),
			'modules' => self::get_modules(),
			'site' => self::get_site_mode(),
			'gateways' => self::get_gateway_support(),
			'urls' => array(
				'settings' => admin_url( 'admin.php?page=wc-settings&tab=subscriptions' ),
				'reports' => admin_url( 'admin.php?page=wc-reports&tab=subscriptions' ),
			),
		);
	}


	/**
	 * Subscription statuses, without the `wc-` prefix the REST API leaves out too.
	 *
	 * @since 2.1.0
	 * @return array List of value/label pairs.
	 */
	public static function get_statuses() {
		$statuses = array();

		foreach ( (array) wcs_get_subscription_statuses() as $slug => $label ) {
			$statuses[] = array(
				'value' => 0 === strpos( $slug, 'wc-' ) ? substr( $slug, 3 ) : $slug,
				'label' => wp_strip_all_tags( (string) $label ),
			);
		}

		return $statuses;
	}


	/**
	 * Billing periods, named as the plugin translates them.
	 *
	 * A period with its interval ("2 months") is a sentence the plugin builds per language, so the
	 * routes send it ready; this list is for choosing one.
	 *
	 * @since 2.1.0
	 * @return array List of value/label pairs.
	 */
	public static function get_periods() {
		$periods = array();

		if ( ! function_exists( 'wcs_get_subscription_period_strings' ) ) {
			return $periods;
		}

		foreach ( (array) wcs_get_subscription_period_strings() as $period => $label ) {
			$periods[] = array(
				'value' => $period,
				'label' => (string) $label,
			);
		}

		return $periods;
	}


	/**
	 * Billing intervals the plugin offers ("every", "every 2nd"…).
	 *
	 * @since 2.1.0
	 * @return array List of value/label pairs.
	 */
	public static function get_intervals() {
		$intervals = array();

		if ( ! function_exists( 'wcs_get_subscription_period_interval_strings' ) ) {
			return $intervals;
		}

		foreach ( (array) wcs_get_subscription_period_interval_strings() as $interval => $label ) {
			$intervals[] = array(
				'value' => (int) $interval,
				'label' => (string) $label,
			);
		}

		return $intervals;
	}


	/**
	 * The plugin's modules that change a screen when they are on.
	 *
	 * @since 2.1.0
	 * @return array Module => bool.
	 */
	public static function get_modules() {
		$prefix = 'woocommerce_subscriptions';

		return array(
			'retry' => class_exists( 'WCS_Retry_Manager' ) && \WCS_Retry_Manager::is_retry_enabled(),
			'gifting' => 'yes' === get_option( $prefix . '_gifting_enable_gifting', 'no' ),
			'switching' => 'no' !== get_option( $prefix . '_allow_switching', 'no' ),
			'early_renewal' => 'yes' === get_option( $prefix . '_enable_early_renewal', 'yes' ),
			'manual_renewals' => 'yes' === get_option( $prefix . '_accept_manual_renewals', 'no' ),
			'simple_subscription' => 'yes' === get_option( $prefix . '_enable_simple_subscription', 'no' ),
			'variable_subscription' => 'yes' === get_option( $prefix . '_enable_variable_subscription', 'no' ),
			'downloads' => 'yes' === get_option( $prefix . '_enable_downloadable_file_linking', 'no' ),
		);
	}


	/**
	 * Whether this site is a copy of the live store.
	 *
	 * On a copy the plugin makes every subscription manual and stops its emails, so a screen that
	 * offers to charge a customer says so instead of looking like it failed.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	public static function get_site_mode() {
		$duplicate = class_exists( 'WCS_Staging' ) && \WCS_Staging::is_duplicate_site();
		$actions = array();

		// The plugin's own notice links, answered on any admin page it shows the notice on.
		if ( $duplicate && current_user_can( 'manage_options' ) ) {
			$nonce = wp_create_nonce( 'wcs_duplicate_site' );

			// Built with add_query_arg(): wp_nonce_url() escapes "&" for HTML, and these go to a link's href as data.
			foreach ( array( 'ignore', 'update' ) as $action ) {
				$actions[ $action ] = add_query_arg(
					array(
						'wc_subscription_duplicate_site' => $action,
						'_wcsnonce' => $nonce,
					),
					self::get_list_url()
				);
			}
		}

		return array(
			'duplicate' => $duplicate,
			'live_url' => $duplicate && method_exists( 'WCS_Staging', 'get_live_site_url' ) ? esc_url_raw( \WCS_Staging::get_live_site_url() ) : '',
			'actions' => $actions,
		);
	}


	/**
	 * What each enabled gateway lets an admin do to a subscription.
	 *
	 * @since 2.1.0
	 * @return array Gateway id => list of supported features.
	 */
	public static function get_gateway_support() {
		$support = array();

		if ( ! WC()->payment_gateways() ) {
			return $support;
		}

		foreach ( WC()->payment_gateways()->payment_gateways() as $gateway ) {
			if ( 'yes' !== $gateway->enabled ) {
				continue;
			}

			$support[ $gateway->id ] = array_values( array_filter( self::GATEWAY_FEATURES, array( $gateway, 'supports' ) ) );
		}

		return $support;
	}
}
