<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\ProductDataPanels;
use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;

use WC_Order;
use WP_Post;
use WP_Term;
use WP_User;

defined('ABSPATH') || exit;

/**
 * Class ObjectFields
 *
 * The fields other plugins add to the form of an object — an order's address, a customer, a user, a
 * term, a variation, a coupon, a product's quick edit, a menu item, an attachment — as data the
 * panel's own form draws and saves.
 *
 * On the native screens those are fields a plugin echoes on a hook and reads back from `$_POST`
 * when the form is posted. Neither reaches a form that saves through REST, and firing the saving
 * hook with an empty `$_POST` would erase what it does not find. So a field arrives here in one of
 * two ways:
 *
 * - **from a native filter that is already data**: `woocommerce_admin_billing_fields` and
 *   `woocommerce_admin_shipping_fields` (an order's address), `woocommerce_customer_meta_fields`
 *   (a customer's profile), `user_contactmethods` (a user's contact info) and
 *   `attachment_fields_to_edit` (a file). The plugin changes nothing.
 * - **from the descriptor**, for what a plugin can only echo:
 *
 *       add_filter( 'flexify-dashboard/fields/term', function ( $groups, $term, $context ) {
 *           if ( 'product_cat' === $context['type'] ) {
 *               $groups[] = array(
 *                   'id' => 'my-plugin',
 *                   'title' => 'My plugin',
 *                   'fields' => array(
 *                       array( 'id' => 'my_meta', 'type' => 'text', 'label' => 'Code' ),
 *                   ),
 *                   // Optional: without it each value goes to the meta named by the field's id.
 *                   'save_callback' => function ( $term, $values ) { … },
 *               );
 *           }
 *
 *           return $groups;
 *       }, 10, 3 );
 *
 *   The scopes are `order-billing`, `order-shipping`, `customer`, `user`, `term`, `variation`,
 *   `coupon`, `product-quick-edit`, `nav-menu-item` and `attachment`; a field is declared as in
 *   `flexify-dashboard/woocommerce/product-data-panels`. `$object` is null for an object that does
 *   not exist yet (a term being added), and `$context['type']` is its taxonomy or post type.
 *
 * It is an admin page that answers JSON, not a REST route, for the reason `ListExtensions` gives:
 * plugins register these filters behind `is_admin()`.
 *
 * - `GET admin.php?page=flexify-dashboard-object-fields&scope=term&id=12&type=product_cat&_wpnonce=<wp_rest nonce>`
 *   answers `groups` (`id`, `title`, `fields`, each field with its `value`).
 * - `POST` to the same address with `{ "values": { "<field id>": <value> } }` stores them and
 *   answers the groups again.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class ObjectFields {

	/**
	 * Hidden page slug.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const PAGE_SLUG = 'flexify-dashboard-object-fields';

	/**
	 * Field types the form draws; any other is left to the classic screen.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const DRAWN_TYPES = array( 'text', 'email', 'url', 'tel', 'number', 'integer', 'date', 'textarea', 'checkbox', 'radio', 'select' );

	/**
	 * Fields of an address the order form already has.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const ADDRESS_FIELDS = array( 'first_name', 'last_name', 'company', 'address_1', 'address_2', 'city', 'postcode', 'country', 'state', 'email', 'phone' );


	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'admin_menu', array( $this, 'register_hidden_page' ) );
	}


	/**
	 * Register the hidden admin page.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_hidden_page() {
		// Each scope checks its own capability: the page itself is for anyone signed in.
		$hook = add_submenu_page( '', 'Object fields', 'Object fields', 'read', self::PAGE_SLUG, '__return_null' );

		// `load-{$hook}` fires before admin-header.php prints anything: answering there sends JSON alone.
		if ( $hook ) {
			add_action( "load-{$hook}", array( $this, 'send' ) );
		}
	}


	/**
	 * Answer with the fields of the requested object, storing the values sent first.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function send() {
		$nonce = isset( $_GET['_wpnonce'] ) ? sanitize_text_field( wp_unslash( $_GET['_wpnonce'] ) ) : '';

		if ( ! wp_verify_nonce( $nonce, 'wp_rest' ) ) {
			wp_send_json_error( null, 403 );
		}

		$scope = isset( $_GET['scope'] ) ? sanitize_key( wp_unslash( $_GET['scope'] ) ) : '';
		$id = isset( $_GET['id'] ) ? absint( wp_unslash( $_GET['id'] ) ) : 0;
		$type = isset( $_GET['type'] ) ? sanitize_key( wp_unslash( $_GET['type'] ) ) : '';

		// Whatever a callback prints would arrive glued to the front of the JSON.
		ob_start();

		$target = $this->describe( $scope, $id, $type );

		if ( $target && 'POST' === ( $_SERVER['REQUEST_METHOD'] ?? '' ) ) {
			$body = json_decode( (string) file_get_contents( 'php://input' ), true );

			// Nothing is stored on an object that does not exist yet: its form saves the fields once it does.
			if ( $target['object'] && is_array( $body ) && is_array( $body['values'] ?? null ) ) {
				$this->save( $target, $body['values'] );
				$target = $this->describe( $scope, $id, $type );
			}
		}

		ob_end_clean();

		if ( ! $target ) {
			wp_send_json_error( null, 403 );
		}

		wp_send_json( array( 'groups' => $this->to_response( $target ) ) );
	}


	/**
	 * The object a scope is about, who may edit it, and the groups of fields plugins add to it.
	 *
	 * @since 2.1.0
	 * @param string $scope Scope name.
	 * @param int    $id Object id; 0 for one that does not exist yet.
	 * @param string $type Taxonomy or post type, for the scopes that have one.
	 * @return array|null {
	 *     @type string      $scope Scope name.
	 *     @type object|null $object The object; null when it does not exist yet.
	 *     @type string      $meta How values are stored by default: `order`, `user`, `term` or `post`.
	 *     @type string      $prefix Prefix of the meta key of a native field (`_billing_`).
	 *     @type array       $groups Groups of normalized fields; a group may carry `save_callback` and `native`.
	 * }
	 */
	private function describe( $scope, $id, $type ) {
		$object = null;
		$meta = 'post';
		$prefix = '';
		$groups = array();

		switch ( $scope ) {
			case 'order-billing':
			case 'order-shipping':
				$object = WooCommerce::is_active() ? wc_get_order( $id ) : null;

				if ( ! $object instanceof WC_Order || ! current_user_can( 'edit_shop_order', $id ) ) {
					return null;
				}

				$kind = 'order-billing' === $scope ? 'billing' : 'shipping';
				$meta = 'order';
				$prefix = "_{$kind}_";
				$type = $object->get_type();

				// Callbacks read the order from the global of the native screen.
				$GLOBALS['theorder'] = $object;

				/** These filters are documented in woocommerce/includes/admin/meta-boxes/class-wc-meta-box-order-data.php */
				$fields = (array) apply_filters( "woocommerce_admin_{$kind}_fields", array_fill_keys( self::ADDRESS_FIELDS, array() ), $object, 'edit' ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.DynamicHooknameFound
				$groups[] = $this->native_group( 'address', '', array_diff_key( $fields, array_flip( self::ADDRESS_FIELDS ) ) );
				break;

			case 'customer':
			case 'user':
				$object = $id ? get_userdata( $id ) : null;

				if ( $id ? ( ! $object || ! current_user_can( 'edit_user', $id ) ) : ! current_user_can( 'create_users' ) ) {
					return null;
				}

				$meta = 'user';

				if ( 'user' === $scope ) {
					$methods = array();

					foreach ( wp_get_user_contact_methods( $object ) as $key => $label ) {
						$methods[ $key ] = array( 'label' => $label );
					}

					$groups[] = $this->native_group( 'contact', __( 'Contact info', 'flexify-dashboard' ), $methods );
				} elseif ( WooCommerce::is_active() && $object && current_user_can( 'manage_woocommerce' ) ) {
					foreach ( $this->customer_sections() as $key => $section ) {
						$groups[] = $this->native_group( (string) $key, (string) ( $section['title'] ?? '' ), (array) ( $section['fields'] ?? array() ) );
					}
				}
				break;

			case 'term':
				$taxonomy = get_taxonomy( $type );
				$object = $id ? get_term( $id, $type ) : null;

				if ( ! $taxonomy || ( $id && ! $object instanceof WP_Term ) || ! current_user_can( $id ? 'edit_term' : $taxonomy->cap->edit_terms, $id ? $id : null ) ) {
					return null;
				}

				$meta = 'term';
				break;

			case 'attachment':
				$object = get_post( $id );

				if ( ! $object instanceof WP_Post || 'attachment' !== $object->post_type || ! current_user_can( 'edit_post', $id ) ) {
					return null;
				}

				$type = 'attachment';
				$groups[] = $this->attachment_group( $object );
				break;

			case 'variation':
			case 'coupon':
			case 'product-quick-edit':
			case 'nav-menu-item':
				$expected = array(
					'variation' => 'product_variation',
					'coupon' => 'shop_coupon',
					'product-quick-edit' => 'product',
					'nav-menu-item' => 'nav_menu_item',
				);
				$object = $id ? get_post( $id ) : null;
				$type = $expected[ $scope ];

				if ( $id && ( ! $object instanceof WP_Post || $object->post_type !== $type ) ) {
					return null;
				}

				if ( 'nav-menu-item' === $scope ? ! current_user_can( 'edit_theme_options' ) : ! ( $id ? current_user_can( 'edit_post', $id ) : current_user_can( get_post_type_object( $type )->cap->edit_posts ?? 'do_not_allow' ) ) ) {
					return null;
				}
				break;

			default:
				return null;
		}

		/**
		 * The groups of fields a plugin adds to the form of an object, described as data.
		 *
		 * @since 2.1.0
		 * @param array       $groups Groups: `id`, `title`, `fields` and, optionally, `save_callback( $object, $values )`.
		 * @param object|null $object The object (WC_Order, WP_User, WP_Term, WP_Post); null when it does not exist yet.
		 * @param array       $context `type`: the taxonomy, the post type or the order type.
		 */
		$described = apply_filters( "flexify-dashboard/fields/{$scope}", array(), $object, array( 'type' => $type ) ); // phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores,WordPress.NamingConventions.PrefixAllGlobals.DynamicHooknameFound

		foreach ( is_array( $described ) ? $described : array() as $index => $group ) {
			$group = $this->normalize_group( $group, $index );

			if ( $group ) {
				$groups[] = $group;
			}
		}

		return array(
			'scope' => $scope,
			'object' => $object ? $object : null,
			'meta' => $meta,
			'prefix' => $prefix,
			'groups' => array_values( array_filter( $groups, fn( $group ) => ! empty( $group['fields'] ) ) ),
		);
	}


	/**
	 * The sections WooCommerce and its extensions add to a customer's profile, without the fields
	 * of the address the panel's own card edits.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	private function customer_sections() {
		if ( ! class_exists( 'WC_Admin_Profile', false ) ) {
			$file = WC_ABSPATH . 'includes/admin/class-wc-admin-profile.php';

			if ( is_readable( $file ) ) {
				include_once $file;
			}
		}

		if ( ! class_exists( 'WC_Admin_Profile', false ) ) {
			return array();
		}

		$core = array( 'email' );

		foreach ( array( 'first_name', 'last_name', 'company', 'address_1', 'address_2', 'city', 'postcode', 'country', 'state', 'phone' ) as $key ) {
			$core[] = $key;
		}

		$sections = array();

		foreach ( (array) ( new \WC_Admin_Profile() )->get_customer_meta_fields() as $key => $section ) {
			$fields = array();

			foreach ( (array) ( $section['fields'] ?? array() ) as $name => $field ) {
				// `copy_billing` is a button of the native form; the address fields have their own card.
				if ( 'button' === ( $field['type'] ?? '' ) || in_array( preg_replace( '/^(billing|shipping)_/', '', (string) $name ), $core, true ) ) {
					continue;
				}

				$fields[ $name ] = $field;
			}

			if ( $fields ) {
				$sections[ $key ] = array(
					'title' => $section['title'] ?? '',
					'fields' => $fields,
				);
			}
		}

		return $sections;
	}


	/**
	 * A group made of fields a native filter answered: `key => array( label, type, options, description )`.
	 *
	 * @since 2.1.0
	 * @param string $id Group id.
	 * @param string $title Group title.
	 * @param array  $fields Fields by key.
	 * @return array
	 */
	private function native_group( $id, $title, array $fields ) {
		$list = array();

		foreach ( $fields as $key => $field ) {
			$field = (array) $field;

			// A field the native screen shows without a control (`show` false hides it from the address only).
			if ( ! is_string( $key ) || '' === $key ) {
				continue;
			}

			$normalized = ProductDataPanels::normalize_field(
				array(
					'id' => $key,
					'type' => $field['type'] ?? 'text',
					'label' => $field['label'] ?? $key,
					'description' => $field['description'] ?? '',
					'options' => $field['options'] ?? array(),
					'placeholder' => $field['placeholder'] ?? '',
				)
			);

			if ( $normalized ) {
				$list[] = $normalized;
			}
		}

		return array(
			'id' => $id,
			'title' => trim( wp_strip_all_tags( $title ) ),
			'fields' => $list,
			'native' => true,
		);
	}


	/**
	 * The fields plugins add to the details of a file (`attachment_fields_to_edit`), the ones that
	 * are a line or a block of text. One a plugin draws with its own markup stays on the classic screen.
	 *
	 * @since 2.1.0
	 * @param WP_Post $attachment The file.
	 * @return array
	 */
	private function attachment_group( WP_Post $attachment ) {
		/** This filter is documented in wp-admin/includes/media.php */
		$all = (array) apply_filters( 'attachment_fields_to_edit', array(), $attachment );
		$fields = array();

		foreach ( $all as $key => $field ) {
			$field = (array) $field;
			$input = $field['input'] ?? 'text';

			if ( ! in_array( $input, array( 'text', 'textarea' ), true ) || ! is_string( $key ) ) {
				continue;
			}

			$normalized = ProductDataPanels::normalize_field(
				array(
					'id' => $key,
					'type' => $input,
					'label' => $field['label'] ?? $key,
					'description' => $field['helps'] ?? '',
					'default' => $field['value'] ?? '',
				)
			);

			if ( $normalized ) {
				$fields[] = $normalized;
			}
		}

		return array(
			'id' => 'attachment',
			'title' => '',
			'fields' => $fields,
			'native' => true,
			// The value comes with the field, and the plugin stores it itself, on its own filter.
			'values' => array_column( $fields, 'default', 'id' ),
			'save_callback' => function ( $post, $values ) {
				/** This filter is documented in wp-admin/includes/ajax-actions.php */
				apply_filters( 'attachment_fields_to_save', get_post( $post->ID, ARRAY_A ), $values );
			},
		);
	}


	/**
	 * A described group checked.
	 *
	 * @since 2.1.0
	 * @param mixed      $group What the plugin declared.
	 * @param int|string $index Its position, for a group without an id.
	 * @return array|null
	 */
	private function normalize_group( $group, $index ) {
		if ( ! is_array( $group ) || ! is_array( $group['fields'] ?? null ) ) {
			return null;
		}

		return array(
			'id' => sanitize_key( (string) ( $group['id'] ?? "group-{$index}" ) ),
			'title' => trim( wp_strip_all_tags( (string) ( $group['title'] ?? '' ) ) ),
			'fields' => array_values( array_filter( array_map( array( ProductDataPanels::class, 'normalize_field' ), $group['fields'] ) ) ),
			'save_callback' => is_callable( $group['save_callback'] ?? null ) ? $group['save_callback'] : null,
		);
	}


	/**
	 * The groups as the form receives them: each field with the value stored for it.
	 *
	 * @since 2.1.0
	 * @param array $target The target, as `describe()` returns it.
	 * @return array
	 */
	private function to_response( array $target ) {
		$groups = array();

		foreach ( $target['groups'] as $group ) {
			$fields = array();

			foreach ( $group['fields'] as $field ) {
				$stored = array_key_exists( $field['id'], $group['values'] ?? array() )
					? $group['values'][ $field['id'] ]
					: ( $target['object'] ? $this->read( $target, $field['id'], ! empty( $group['native'] ) ) : null );

				$field['value'] = $this->to_form_value( $field, null === $stored || '' === $stored ? $field['default'] : $stored );
				$field['drawn'] = in_array( $field['type'], self::DRAWN_TYPES, true );

				unset( $field['default'] );

				$fields[] = $field;
			}

			$groups[] = array(
				'id' => $group['id'],
				'title' => $group['title'],
				'fields' => $fields,
			);
		}

		return $groups;
	}


	/**
	 * Store the values sent, each checked against its field.
	 *
	 * @since 2.1.0
	 * @param array $target The target, as `describe()` returns it.
	 * @param array $submitted Values by field id.
	 * @return void
	 */
	private function save( array $target, array $submitted ) {
		foreach ( $target['groups'] as $group ) {
			$values = $this->clean( $group['fields'], $submitted );

			if ( ! $values ) {
				continue;
			}

			if ( ! empty( $group['save_callback'] ) ) {
				call_user_func( $group['save_callback'], $target['object'], $values );
				continue;
			}

			foreach ( $values as $key => $value ) {
				$this->write( $target, $key, $value, ! empty( $group['native'] ) );
			}
		}

		if ( 'order' === $target['meta'] ) {
			$target['object']->save();
		}
	}


	/**
	 * What is stored for a field.
	 *
	 * @since 2.1.0
	 * @param array  $target The target.
	 * @param string $key Field id.
	 * @param bool   $native Whether the field came from a native filter, whose key takes the scope's prefix.
	 * @return mixed
	 */
	private function read( array $target, $key, $native ) {
		$key = ( $native ? $target['prefix'] : '' ) . $key;
		$object = $target['object'];

		switch ( $target['meta'] ) {
			case 'order':
				return $object->get_meta( $key, true );

			case 'user':
				return get_user_meta( $object->ID, $key, true );

			case 'term':
				return get_term_meta( $object->term_id, $key, true );
		}

		return get_post_meta( $object->ID, $key, true );
	}


	/**
	 * Store the value of a field.
	 *
	 * @since 2.1.0
	 * @param array  $target The target.
	 * @param string $key Field id.
	 * @param mixed  $value Clean value.
	 * @param bool   $native Whether the field came from a native filter.
	 * @return void
	 */
	private function write( array $target, $key, $value, $native ) {
		$key = ( $native ? $target['prefix'] : '' ) . $key;
		$object = $target['object'];

		switch ( $target['meta'] ) {
			case 'order':
				$object->update_meta_data( $key, $value );
				return;

			case 'user':
				update_user_meta( $object->ID, $key, $value );
				return;

			case 'term':
				update_term_meta( $object->term_id, $key, $value );
				return;
		}

		update_post_meta( $object->ID, $key, $value );
	}


	/**
	 * A stored value as the form holds it: a boolean for a checkbox, a string otherwise.
	 *
	 * @since 2.1.0
	 * @param array $field A normalized field.
	 * @param mixed $value Stored value.
	 * @return bool|string
	 */
	private function to_form_value( array $field, $value ) {
		if ( 'checkbox' === $field['type'] ) {
			return in_array( $value, array( true, 1, '1', 'yes', 'on', 'true' ), true );
		}

		return is_scalar( $value ) ? (string) $value : '';
	}


	/**
	 * The values that may be stored: of a field that exists, is drawn and is not locked, each in
	 * the shape of its type.
	 *
	 * @since 2.1.0
	 * @param array $fields Normalized fields.
	 * @param array $submitted Values by field id.
	 * @return array Field id => value to store.
	 */
	private function clean( array $fields, array $submitted ) {
		$clean = array();

		foreach ( $fields as $field ) {
			if ( ! array_key_exists( $field['id'], $submitted ) || $field['disabled'] || ! in_array( $field['type'], self::DRAWN_TYPES, true ) ) {
				continue;
			}

			$raw = $submitted[ $field['id'] ];

			if ( 'checkbox' === $field['type'] ) {
				$clean[ $field['id'] ] = in_array( $raw, array( true, 1, '1', 'yes', 'on', 'true' ), true ) ? 'yes' : 'no';
				continue;
			}

			if ( ! is_scalar( $raw ) && null !== $raw ) {
				continue;
			}

			$raw = (string) $raw;

			switch ( $field['type'] ) {
				case 'select':
				case 'radio':
					if ( '' === $raw || in_array( $raw, array_column( $field['options'], 'value' ), true ) ) {
						$clean[ $field['id'] ] = $raw;
					}
					break;

				case 'number':
				case 'integer':
					if ( '' === $raw || is_numeric( $raw ) ) {
						$clean[ $field['id'] ] = $raw;
					}
					break;

				case 'email':
					$clean[ $field['id'] ] = sanitize_email( $raw );
					break;

				case 'url':
					$clean[ $field['id'] ] = esc_url_raw( $raw );
					break;

				case 'textarea':
					$clean[ $field['id'] ] = sanitize_textarea_field( $raw );
					break;

				default:
					$clean[ $field['id'] ] = sanitize_text_field( $raw );
			}
		}

		return $clean;
	}
}
