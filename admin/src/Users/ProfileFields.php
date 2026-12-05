<?php

namespace MeuMouse\Flexify_Dashboard\Users;

use WP_Error;

defined('ABSPATH') || exit;

/**
 * Class ProfileFields
 *
 * The fields a site adds to its users' profiles, and how complete a profile is.
 *
 * The definitions are one option; each value is a user meta under the field's own key, so a field
 * can be pointed at a meta another plugin already writes (`billing_cpf`). The REST route of the
 * users screen and the customer panel of Account Genius both read and write through this class,
 * which is what keeps the two in step.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Users
 * @author MeuMouse.com
 */
class ProfileFields {

	/**
	 * Option holding the field definitions, in the order they are shown.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	public const OPTION = 'flexify_dashboard_user_fields';

	/**
	 * User meta holding the phone of the account, in international form (`+5511961234567`).
	 *
	 * @since 2.1.0
	 * @var string
	 */
	public const PHONE_META = 'user_phone';

	/**
	 * Field types. Each one is a type the form of Account Genius draws too, by the same name.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	public const TYPES = array( 'text', 'textarea', 'number', 'email', 'tel', 'url', 'date', 'select', 'toggle' );

	/**
	 * Meta WordPress manages itself: a field must never be a second way of writing them.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	private const RESERVED = array(
		'nickname', 'first_name', 'last_name', 'description', 'rich_editing', 'syntax_highlighting', 'comment_shortcuts',
		'admin_color', 'use_ssl', 'show_admin_bar_front', 'locale', 'session_tokens', 'dismissed_wp_pointers',
		'default_password_nag', 'profile_pic', self::PHONE_META,
	);


	/**
	 * The field definitions, in order.
	 *
	 * @since 2.1.0
	 * @return array[]
	 */
	public static function all() {
		$stored = get_option( self::OPTION, array() );

		return is_array( $stored ) ? array_values( $stored ) : array();
	}


	/**
	 * Replace the field definitions.
	 *
	 * @since 2.1.0
	 * @param array $fields Definitions as the screen sends them.
	 * @return array[]|WP_Error The definitions stored, or what is wrong with which field.
	 */
	public static function save( $fields ) {
		$clean = array();
		$errors = array();

		foreach ( array_values( (array) $fields ) as $index => $field ) {
			$field = self::sanitize_definition( (array) $field );
			$problem = self::definition_problem( $field, $clean );

			if ( $problem ) {
				$errors[ (string) $index ] = $problem;
				continue;
			}

			$clean[ $field['key'] ] = $field;
		}

		if ( $errors ) {
			return new WP_Error( 'rest_invalid_fields', __( 'Some fields could not be saved.', 'flexify-dashboard' ), array( 'status' => 422, 'fields' => $errors ) );
		}

		update_option( self::OPTION, array_values( $clean ), false );

		return array_values( $clean );
	}


	/**
	 * The fields with a user's values.
	 *
	 * @since 2.1.0
	 * @param int  $user_id User ID.
	 * @param bool $customer_only Only the fields the user fills in themself.
	 * @return array[]
	 */
	public static function for_user( $user_id, $customer_only = false ) {
		$fields = array();

		foreach ( self::all() as $field ) {
			if ( $customer_only && empty( $field['customer'] ) ) {
				continue;
			}

			$value = get_user_meta( $user_id, $field['key'], true );
			$field['value'] = 'toggle' === $field['type'] ? ! empty( $value ) && 'no' !== $value : ( is_scalar( $value ) ? (string) $value : '' );
			$fields[] = $field;
		}

		return $fields;
	}


	/**
	 * Store values of a user. Fields missing from the input are left as they are.
	 *
	 * @since 2.1.0
	 * @param int   $user_id User ID.
	 * @param array $input Field key => value.
	 * @param bool  $customer_only Only accept the fields the user fills in themself.
	 * @return true|WP_Error
	 */
	public static function update( $user_id, $input, $customer_only = false ) {
		$values = array();
		$errors = array();

		foreach ( self::all() as $field ) {
			$key = $field['key'];

			if ( ! array_key_exists( $key, (array) $input ) || ( $customer_only && empty( $field['customer'] ) ) ) {
				continue;
			}

			$value = self::sanitize_value( $field, $input[ $key ] );

			if ( is_wp_error( $value ) ) {
				$errors[ $key ] = $value->get_error_message();
			} elseif ( '' === $value && ! empty( $field['required'] ) ) {
				$errors[ $key ] = __( 'This field is required.', 'flexify-dashboard' );
			} else {
				$values[ $key ] = $value;
			}
		}

		if ( $errors ) {
			return new WP_Error( 'rest_invalid_fields', __( 'Check the highlighted fields.', 'flexify-dashboard' ), array( 'status' => 422, 'fields' => $errors ) );
		}

		foreach ( $values as $key => $value ) {
			if ( '' === $value ) {
				delete_user_meta( $user_id, $key );
			} else {
				update_user_meta( $user_id, $key, $value );
			}
		}

		return true;
	}


	/**
	 * How complete a profile is.
	 *
	 * The checks and their equal weights are the ones the customer panel of Account Genius counts
	 * (name, phone, billing address and, with its Avatar module, the picture), so both screens show
	 * the same figure. Change one and the other has to follow.
	 *
	 * @since 2.1.0
	 * @param int $user_id User ID.
	 * @return array{percent: int, checks: array[]}
	 */
	public static function completion( $user_id ) {
		$user = get_userdata( $user_id );
		$checks = array(
			array( 'id' => 'name', 'label' => __( 'Name', 'flexify-dashboard' ), 'done' => $user && '' !== (string) $user->first_name && '' !== (string) $user->last_name ),
			array( 'id' => 'phone', 'label' => __( 'Phone', 'flexify-dashboard' ), 'done' => '' !== self::phone( $user_id ) ),
		);

		if ( function_exists( 'wc_get_account_formatted_address' ) ) {
			$checks[] = array( 'id' => 'billing', 'label' => __( 'Billing address', 'flexify-dashboard' ), 'done' => '' !== trim( (string) wc_get_account_formatted_address( 'billing', $user_id ) ) );
		}

		if ( self::has_avatar_module() ) {
			$checks[] = array( 'id' => 'picture', 'label' => __( 'Profile picture', 'flexify-dashboard' ), 'done' => (bool) wp_get_attachment_image_url( (int) get_user_meta( $user_id, 'profile_pic', true ), 'thumbnail' ) );
		}

		$done = count( array_filter( wp_list_pluck( $checks, 'done' ) ) );

		return array(
			'percent' => (int) round( $done / count( $checks ) * 100 ),
			'checks'  => $checks,
		);
	}


	/**
	 * The phone of the account, in international form: the `user_phone` meta, which is the one
	 * Account Genius keeps too, else the billing one.
	 *
	 * @since 2.1.0
	 * @param int $user_id User ID.
	 * @return string
	 */
	public static function phone( $user_id ) {
		if ( class_exists( '\MeuMouse\Account_Genius\Customer\Phone' ) ) {
			return (string) \MeuMouse\Account_Genius\Customer\Phone::get( $user_id );
		}

		// A number that was removed is stored empty, so the billing phone does not come back in its place.
		if ( metadata_exists( 'user', $user_id, self::PHONE_META ) ) {
			return (string) get_user_meta( $user_id, self::PHONE_META, true );
		}

		return (string) get_user_meta( $user_id, 'billing_phone', true );
	}


	/**
	 * Store the phone of the account. An empty one removes it.
	 *
	 * With Account Genius active the number goes through its own setter, so what listens to a
	 * customer changing their number there hears this change too.
	 *
	 * @since 2.1.0
	 * @param int    $user_id User ID.
	 * @param string $phone Number as typed, in any punctuation.
	 * @return true|WP_Error
	 */
	public static function set_phone( $user_id, $phone ) {
		$phone = trim( (string) $phone );
		$digits = preg_replace( '/\D+/', '', $phone );

		// E.164: up to fifteen digits, country code included. Fewer than eight is no number anywhere.
		if ( '' !== $phone && ( strlen( $digits ) < 8 || strlen( $digits ) > 15 ) ) {
			return new WP_Error( 'rest_invalid_phone', __( 'Enter a valid phone number, with the country code.', 'flexify-dashboard' ), array( 'status' => 400 ) );
		}

		$number = '' === $phone ? '' : '+' . $digits;

		if ( class_exists( '\MeuMouse\Account_Genius\Customer\Phone' ) && is_callable( array( '\MeuMouse\Account_Genius\Customer\Phone', 'set' ) ) ) {
			\MeuMouse\Account_Genius\Customer\Phone::set( $user_id, $number );
		} else {
			update_user_meta( $user_id, self::PHONE_META, $number );
		}

		return true;
	}


	/**
	 * Whether Account Genius is letting customers upload a picture.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	private static function has_avatar_module() {
		if ( ! function_exists( 'account_genius' ) || ! account_genius() ) {
			return false;
		}

		try {
			return (bool) account_genius()->container()->get( 'modules' )->is_active( 'avatar' );
		} catch ( \Throwable $error ) {
			return false;
		}
	}


	/**
	 * One definition with every key present and nothing else.
	 *
	 * @since 2.1.0
	 * @param array $field Definition as sent.
	 * @return array
	 */
	private static function sanitize_definition( array $field ) {
		$type = isset( $field['type'] ) && in_array( $field['type'], self::TYPES, true ) ? $field['type'] : 'text';
		$options = array();

		if ( 'select' === $type ) {
			foreach ( (array) ( $field['options'] ?? array() ) as $option ) {
				$label = sanitize_text_field( (string) ( is_array( $option ) ? ( $option['label'] ?? '' ) : $option ) );
				$value = sanitize_text_field( (string) ( is_array( $option ) ? ( $option['value'] ?? $label ) : $option ) );

				if ( '' !== $value ) {
					$options[] = array( 'value' => $value, 'label' => '' !== $label ? $label : $value );
				}
			}
		}

		return array(
			'key'         => preg_replace( '/[^a-z0-9_]/', '', strtolower( (string) ( $field['key'] ?? '' ) ) ),
			'label'       => sanitize_text_field( (string) ( $field['label'] ?? '' ) ),
			'type'        => $type,
			'required'    => ! empty( $field['required'] ),
			'hint'        => sanitize_text_field( (string) ( $field['hint'] ?? '' ) ),
			'placeholder' => sanitize_text_field( (string) ( $field['placeholder'] ?? '' ) ),
			'options'     => $options,
			'customer'    => ! empty( $field['customer'] ),
		);
	}


	/**
	 * What keeps a definition from being stored, if anything.
	 *
	 * @since 2.1.0
	 * @param array $field Sanitized definition.
	 * @param array $taken Definitions already accepted, by key.
	 * @return string Empty when the definition is fine.
	 */
	private static function definition_problem( array $field, array $taken ) {
		global $wpdb;

		$key = $field['key'];

		if ( '' === $field['label'] ) {
			return __( 'Give the field a label.', 'flexify-dashboard' );
		}

		if ( '' === $key || '_' === $key[0] ) {
			return __( 'The key takes lowercase letters, numbers and underscores, and starts with a letter or a number.', 'flexify-dashboard' );
		}

		// Roles and levels live in meta named after the table prefix; a field over them would hand out roles.
		if ( in_array( $key, self::RESERVED, true ) || 0 === strpos( $key, $wpdb->base_prefix ) || is_protected_meta( $key, 'user' ) ) {
			return __( 'This key belongs to WordPress. Choose another.', 'flexify-dashboard' );
		}

		if ( isset( $taken[ $key ] ) ) {
			return __( 'Another field already uses this key.', 'flexify-dashboard' );
		}

		if ( 'select' === $field['type'] && ! $field['options'] ) {
			return __( 'A list needs at least one option.', 'flexify-dashboard' );
		}

		return '';
	}


	/**
	 * A value as it is stored, or why it cannot be.
	 *
	 * @since 2.1.0
	 * @param array $field Definition.
	 * @param mixed $value Value as sent.
	 * @return string|WP_Error
	 */
	private static function sanitize_value( array $field, $value ) {
		if ( 'toggle' === $field['type'] ) {
			return filter_var( $value, FILTER_VALIDATE_BOOLEAN ) ? '1' : '';
		}

		$value = is_scalar( $value ) ? trim( (string) wp_unslash( $value ) ) : '';

		if ( '' === $value ) {
			return '';
		}

		switch ( $field['type'] ) {
			case 'textarea':
				return sanitize_textarea_field( $value );

			case 'number':
				return is_numeric( $value ) ? (string) ( $value + 0 ) : new WP_Error( 'invalid', __( 'Enter a number.', 'flexify-dashboard' ) );

			case 'email':
				return is_email( $value ) ? sanitize_email( $value ) : new WP_Error( 'invalid', __( 'Enter a valid email address.', 'flexify-dashboard' ) );

			case 'url':
				$url = esc_url_raw( $value );

				return '' !== $url ? $url : new WP_Error( 'invalid', __( 'Enter a valid address.', 'flexify-dashboard' ) );

			case 'date':
				$date = \DateTime::createFromFormat( '!Y-m-d', $value );

				return $date && $date->format( 'Y-m-d' ) === $value ? $value : new WP_Error( 'invalid', __( 'Enter a valid date.', 'flexify-dashboard' ) );

			case 'select':
				return in_array( $value, wp_list_pluck( $field['options'], 'value' ), true ) ? $value : new WP_Error( 'invalid', __( 'Choose one of the options.', 'flexify-dashboard' ) );
		}

		return sanitize_text_field( $value );
	}
}
