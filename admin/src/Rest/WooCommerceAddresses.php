<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use WC_Customer;
use WC_Validation;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

defined('ABSPATH') || exit;

/**
 * Class WooCommerceAddresses
 *
 * The billing and shipping addresses of a user, as forms.
 *
 * `wc/v3/customers` knows the address keys WooCommerce ships with and nothing else. The fields here
 * are the ones `WC_Countries::get_address_fields()` answers for the address's country, which is
 * where other plugins add theirs (Brazilian Market on WooCommerce: CPF, CNPJ, number,
 * neighbourhood) — the same list, in the same shape, the customer fills in on their account with
 * Account Genius.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class WooCommerceAddresses {

	/**
	 * REST namespace.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private const REST_NAMESPACE = 'flexify-dashboard/v1';

	/**
	 * Field types the screen draws. Anything else a plugin invents is drawn as text.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	private const TYPES = array( 'text', 'email', 'tel', 'select', 'radio', 'textarea', 'checkbox', 'hidden', 'number', 'date' );


	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
	}


	/**
	 * Register the routes.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_routes() {
		if ( ! class_exists( 'WooCommerce' ) ) {
			return;
		}

		$id = array(
			'type'              => 'integer',
			'required'          => true,
			'sanitize_callback' => function ( $value ) {
				return absint( $value );
			},
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/users/(?P<id>\d+)/addresses',
			array(
				'methods'             => 'GET',
				'callback'            => array( $this, 'get_addresses' ),
				'permission_callback' => array( $this, 'permissions_check' ),
				'args'                => array( 'id' => $id ),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/users/(?P<id>\d+)/addresses/(?P<type>billing|shipping)',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( $this, 'get_address' ),
					'permission_callback' => array( $this, 'permissions_check' ),
					'args'                => array(
						'id'      => $id,
						// The fields of an address depend on its country: this asks for another country's.
						'country' => array(
							'type'              => 'string',
							'sanitize_callback' => 'sanitize_text_field',
						),
					),
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( $this, 'save_address' ),
					'permission_callback' => array( $this, 'permissions_check' ),
					'args'                => array( 'id' => $id ),
				),
			)
		);
	}


	/**
	 * The addresses of a customer are the store's to manage, by whoever may edit that user.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error
	 */
	public function permissions_check( WP_REST_Request $request ) {
		if ( current_user_can( 'manage_woocommerce' ) && current_user_can( 'edit_user', (int) $request['id'] ) ) {
			return true;
		}

		return new WP_Error( 'rest_forbidden', __( 'You are not allowed to edit this user.', 'flexify-dashboard' ), array( 'status' => rest_authorization_required_code() ) );
	}


	/**
	 * Every address the store keeps for the user: billing, and shipping where the store ships.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_addresses( WP_REST_Request $request ) {
		$user_id = (int) $request['id'];

		if ( ! get_userdata( $user_id ) ) {
			return $this->not_found();
		}

		$addresses = array();

		foreach ( $this->enabled_types() as $type ) {
			$addresses[] = $this->address( $user_id, $type );
		}

		return rest_ensure_response( $addresses );
	}


	/**
	 * One address as a form.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_address( WP_REST_Request $request ) {
		$user_id = (int) $request['id'];
		$type = (string) $request['type'];

		if ( ! get_userdata( $user_id ) || ! in_array( $type, $this->enabled_types(), true ) ) {
			return $this->not_found();
		}

		return rest_ensure_response( $this->address( $user_id, $type, (string) $request->get_param( 'country' ) ) );
	}


	/**
	 * Save one address. The body is `field key => value` (`billing_city`).
	 *
	 * A field left empty is saved empty even when the checkout requires it: the staff corrects a
	 * postcode without being asked for a document the customer never gave. What is filled in still
	 * has to be valid.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function save_address( WP_REST_Request $request ) {
		$user_id = (int) $request['id'];
		$type = (string) $request['type'];

		if ( ! get_userdata( $user_id ) || ! in_array( $type, $this->enabled_types(), true ) ) {
			return $this->not_found();
		}

		$input = $request->get_json_params();
		$input = is_array( $input ) ? $input : $request->get_body_params();
		$countries = $this->countries( $type );
		$country = wc_clean( wp_unslash( (string) ( $input[ $type . '_country' ] ?? '' ) ) );
		$values = array();
		$errors = array();

		foreach ( $this->raw_fields( $type, $country ) as $key => $field ) {
			$key = (string) $key;
			$value = $this->sanitize( (array) $field, $input[ $key ] ?? '' );
			$rules = (array) ( $field['validate'] ?? array() );

			// An e-mail field is one whatever rules it declares.
			if ( 'email' === ( $field['type'] ?? '' ) ) {
				$rules[] = 'email';
			}

			if ( '' !== $value ) {
				if ( ! $this->is_valid( $rules, $value, $country, $key, $countries ) ) {
					/* translators: %s: field label */
					$errors[ $key ] = sprintf( __( '%s is not valid.', 'flexify-dashboard' ), $this->text( (string) ( $field['label'] ?? $key ) ) );
				} elseif ( in_array( 'postcode', $rules, true ) ) {
					$value = wc_format_postcode( $value, $country );
				}
			}

			$values[ $key ] = $value;
		}

		if ( $errors ) {
			return new WP_Error( 'rest_invalid_fields', __( 'Check the highlighted fields.', 'flexify-dashboard' ), array( 'status' => 422, 'fields' => $errors ) );
		}

		$customer = new WC_Customer( $user_id );

		foreach ( $values as $key => $value ) {
			if ( is_callable( array( $customer, "set_{$key}" ) ) ) {
				call_user_func( array( $customer, "set_{$key}" ), $value );
			} else {
				// A field another plugin added has no setter: it is a meta of the customer.
				$customer->update_meta_data( $key, $value );
			}
		}

		$customer->save();

		return rest_ensure_response( $this->address( $user_id, $type ) );
	}


	/**
	 * The address types the store uses.
	 *
	 * @since 2.1.0
	 * @return string[]
	 */
	private function enabled_types() {
		return wc_shipping_enabled() && ! wc_ship_to_billing_address_only() ? array( 'billing', 'shipping' ) : array( 'billing' );
	}


	/**
	 * An address as a form: its country and the fields that country has, with the saved values.
	 *
	 * @since 2.1.0
	 * @param int    $user_id User ID.
	 * @param string $type billing or shipping.
	 * @param string $country Country to build the fields for; the saved one when empty.
	 * @return array
	 */
	private function address( $user_id, $type, $country = '' ) {
		$customer = new WC_Customer( $user_id );
		$countries = $this->countries( $type );
		$saved = (string) call_user_func( array( $customer, "get_{$type}_country" ) );

		if ( '' === $country || ! isset( $countries[ $country ] ) ) {
			$country = '' !== $saved ? $saved : (string) WC()->countries->get_base_country();
		}

		$fields = array();

		foreach ( $this->raw_fields( $type, $country ) as $key => $field ) {
			$fields[] = $this->shape_field( (string) $key, (array) $field, $this->value( $customer, (string) $key ), $country, $countries );
		}

		return array(
			'type'    => $type,
			'country' => $country,
			'fields'  => $fields,
		);
	}


	/**
	 * WooCommerce's field definitions of an address for a country, in the order they are shown.
	 *
	 * @since 2.1.0
	 * @param string $type billing or shipping.
	 * @param string $country Country code.
	 * @return array<string, array>
	 */
	private function raw_fields( $type, $country ) {
		$fields = (array) WC()->countries->get_address_fields( $country, $type . '_' );

		uasort(
			$fields,
			function ( $a, $b ) {
				return (int) ( $a['priority'] ?? 0 ) <=> (int) ( $b['priority'] ?? 0 );
			}
		);

		return $fields;
	}


	/**
	 * Countries an address of this type may be in.
	 *
	 * @since 2.1.0
	 * @param string $type billing or shipping.
	 * @return array<string, string>
	 */
	private function countries( $type ) {
		return 'shipping' === $type ? (array) WC()->countries->get_shipping_countries() : (array) WC()->countries->get_allowed_countries();
	}


	/**
	 * Saved value of a field: a property of the customer, or a meta when a plugin added the field.
	 *
	 * @since 2.1.0
	 * @param WC_Customer $customer Customer.
	 * @param string      $key Field key.
	 * @return string
	 */
	private function value( WC_Customer $customer, $key ) {
		if ( is_callable( array( $customer, "get_{$key}" ) ) ) {
			return (string) call_user_func( array( $customer, "get_{$key}" ) );
		}

		$value = $customer->get_meta( $key );

		return is_scalar( $value ) ? (string) $value : '';
	}


	/**
	 * A field as the screen draws it.
	 *
	 * @since 2.1.0
	 * @param string $key Field key.
	 * @param array  $field WooCommerce field.
	 * @param string $value Saved value.
	 * @param string $country Country of the address.
	 * @param array  $countries Countries allowed.
	 * @return array
	 */
	private function shape_field( $key, array $field, $value, $country, array $countries ) {
		$type = (string) ( $field['type'] ?? 'text' );
		$options = array();

		if ( 'country' === $type ) {
			$options = $countries;
			$type = 'select';
		} elseif ( 'state' === $type ) {
			// A country with no list of states takes the state as free text.
			$options = (array) WC()->countries->get_states( $country );
			$type = $options ? 'select' : 'text';
		} elseif ( in_array( $type, array( 'select', 'radio' ), true ) ) {
			$options = (array) ( $field['options'] ?? array() );
		}

		$shaped_options = array();

		foreach ( $options as $option_value => $label ) {
			$shaped_options[] = array( 'value' => (string) $option_value, 'label' => $this->text( (string) $label ) );
		}

		return array(
			'key'         => $key,
			'label'       => $this->text( (string) ( $field['label'] ?? '' ) ),
			'type'        => in_array( $type, self::TYPES, true ) ? $type : 'text',
			'required'    => ! empty( $field['required'] ),
			'placeholder' => (string) ( $field['placeholder'] ?? '' ),
			'width'       => array_intersect( (array) ( $field['class'] ?? array() ), array( 'form-row-first', 'form-row-last' ) ) ? 'half' : 'full',
			'options'     => $shaped_options,
			'value'       => $value,
			// Changing it changes which fields the address has.
			'reload'      => 'country' === ( $field['type'] ?? '' ),
		);
	}


	/**
	 * A submitted value, cleaned the way WooCommerce cleans it.
	 *
	 * @since 2.1.0
	 * @param array $field Field.
	 * @param mixed $value Value as sent.
	 * @return string
	 */
	private function sanitize( array $field, $value ) {
		if ( 'checkbox' === ( $field['type'] ?? '' ) ) {
			return filter_var( $value, FILTER_VALIDATE_BOOLEAN ) ? '1' : '';
		}

		$value = is_scalar( $value ) ? (string) wp_unslash( $value ) : '';

		// An e-mail is not passed through sanitize_email(): it would turn a mistyped address into an
		// empty one and save that, where the form should say the address is wrong.
		return 'textarea' === ( $field['type'] ?? '' ) ? sanitize_textarea_field( $value ) : (string) wc_clean( $value );
	}


	/**
	 * Whether a value passes the rules WooCommerce gives its field.
	 *
	 * @since 2.1.0
	 * @param array  $rules Rules (postcode, phone, email, state).
	 * @param string $value Value.
	 * @param string $country Country of the address.
	 * @param string $key Field key.
	 * @param array  $countries Countries allowed.
	 * @return bool
	 */
	private function is_valid( array $rules, $value, $country, $key, array $countries ) {
		if ( '_country' === substr( $key, -8 ) && ! isset( $countries[ $value ] ) ) {
			return false;
		}

		foreach ( $rules as $rule ) {
			$states = 'state' === $rule ? (array) WC()->countries->get_states( $country ) : array();

			if (
				( 'postcode' === $rule && ! WC_Validation::is_postcode( $value, $country ) )
				|| ( 'phone' === $rule && ! WC_Validation::is_phone( $value ) )
				|| ( 'email' === $rule && ! is_email( $value ) )
				|| ( 'state' === $rule && $states && ! array_key_exists( strtoupper( $value ), $states ) )
			) {
				return false;
			}
		}

		return true;
	}


	/**
	 * A label as plain text: WooCommerce and its extensions write them as HTML.
	 *
	 * @since 2.1.0
	 * @param string $label Label.
	 * @return string
	 */
	private function text( $label ) {
		return trim( html_entity_decode( wp_strip_all_tags( $label ), ENT_QUOTES, 'UTF-8' ) );
	}


	/**
	 * No such user, or no such address in this store.
	 *
	 * @since 2.1.0
	 * @return WP_Error
	 */
	private function not_found() {
		return new WP_Error( 'rest_not_found', __( 'This address does not exist.', 'flexify-dashboard' ), array( 'status' => 404 ) );
	}
}
