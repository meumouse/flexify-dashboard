<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;

use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined('ABSPATH') || exit;

/**
 * Class WooCommercePayments
 *
 * What the payments screen needs and `wc/v3/payment_gateways` does not give: the bank accounts of
 * the direct bank transfer gateway. WooCommerce keeps them in an option of their own and edits them
 * with a table the REST API leaves out.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class WooCommercePayments {

	/**
	 * Option where WooCommerce stores the bank accounts.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const BACS_ACCOUNTS = 'woocommerce_bacs_accounts';

	/**
	 * Fields of a bank account, as WooCommerce names them.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const ACCOUNT_FIELDS = array( 'account_name', 'account_number', 'bank_name', 'sort_code', 'iban', 'bic' );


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
	 * Register the routes, only with WooCommerce active.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_routes() {
		if ( ! WooCommerce::is_active() ) {
			return;
		}

		register_rest_route(
			'flexify-dashboard/v1',
			'/woocommerce/payments/bacs-accounts',
			array(
				array(
					'methods' => WP_REST_Server::READABLE,
					'callback' => array( $this, 'get_accounts' ),
					'permission_callback' => array( $this, 'can_manage' ),
				),
				array(
					'methods' => WP_REST_Server::EDITABLE,
					'callback' => array( $this, 'update_accounts' ),
					'permission_callback' => array( $this, 'can_manage' ),
					'args' => array(
						'accounts' => array(
							'type' => 'array',
							'required' => true,
							'items' => array( 'type' => 'object' ),
						),
					),
				),
			)
		);
	}


	/**
	 * Only who manages the store sees and changes its bank accounts.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	public function can_manage() {
		return current_user_can( 'manage_woocommerce' );
	}


	/**
	 * The bank accounts.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response
	 */
	public function get_accounts() {
		return new WP_REST_Response( self::read_accounts() );
	}


	/**
	 * Replace the bank accounts. Empty rows (every field blank) are dropped, as the native table does.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request with `accounts`.
	 * @return WP_REST_Response
	 */
	public function update_accounts( WP_REST_Request $request ) {
		$accounts = array();

		foreach ( (array) $request->get_param( 'accounts' ) as $row ) {
			$account = array();

			foreach ( self::ACCOUNT_FIELDS as $field ) {
				$account[ $field ] = sanitize_text_field( (string) ( is_array( $row ) && isset( $row[ $field ] ) ? $row[ $field ] : '' ) );
			}

			if ( '' !== implode( '', $account ) ) {
				$accounts[] = $account;
			}
		}

		update_option( self::BACS_ACCOUNTS, $accounts );

		return new WP_REST_Response( self::read_accounts() );
	}


	/**
	 * The stored accounts, every field present.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	private static function read_accounts() {
		$accounts = array();

		foreach ( (array) get_option( self::BACS_ACCOUNTS, array() ) as $row ) {
			$account = array();

			foreach ( self::ACCOUNT_FIELDS as $field ) {
				$account[ $field ] = is_array( $row ) && isset( $row[ $field ] ) ? (string) $row[ $field ] : '';
			}

			$accounts[] = $account;
		}

		return $accounts;
	}
}
