<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\WooCommerce;

use WC_Product;
use WP_Error;
use WP_REST_Request;

defined('ABSPATH') || exit;

/**
 * Class ProductDataPanels
 *
 * The tabs extensions add to WooCommerce's "Product data" box, drawn by the plugin's product editor.
 *
 * A tab's panel is markup an extension prints on `woocommerce_product_data_panels` and saves from
 * `$_POST` on `woocommerce_process_product_meta`. Neither can run in the editor: it reads the
 * product from the REST API, and moving that markup into it is what the project forbids. So an
 * extension describes its panel as data, with the `flexify-dashboard/woocommerce/product-data-panels`
 * filter, keyed by the key of its tab:
 *
 *     add_filter( 'flexify-dashboard/woocommerce/product-data-panels', function ( $panels ) {
 *         $panels['my_tab'] = array(
 *             'groups' => array(
 *                 array(
 *                     'id' => 'main',
 *                     'title' => 'Options',
 *                     'fields' => array(
 *                         array( 'id' => 'my_meta_key', 'type' => 'checkbox', 'label' => 'Enable' ),
 *                         array( 'id' => 'my_amount', 'type' => 'number', 'label' => 'Amount', 'depends_on' => array( 'my_meta_key' => 'yes' ) ),
 *                     ),
 *                 ),
 *             ),
 *         );
 *
 *         return $panels;
 *     } );
 *
 * The title and the product types the panel shows for come from the tab itself (its `label` and its
 * `show_if_*` / `hide_if_*` classes), so they are declared once. Fields an extension prints inside a
 * core tab have no tab of their own: their panel takes any key that is not a core tab's and declares
 * `title` and `types` (the product types it shows for) itself. A group may carry `types` too, for
 * fields that only some of the panel's types have, and a panel `columns => 2`, to draw its fields side
 * by side where the card is wide enough. A field's `id` is the product meta
 * key it reads and writes. Besides `id`, `type` and `label`, a field may carry `description`,
 * `options` (`value => label`), `placeholder`, `default`, `min`, `max`, `step`, `disabled` (shown
 * and never written) and `depends_on` (`array( other_id => value )`: shown only while that field
 * holds that value; a checkbox holds `yes` or `no`). A panel may carry `notices`
 * (`array( 'type' => 'info'|'warning', 'message' => '…', 'link' => array( 'url' => '…', 'label' => '…', 'new_tab' => false ) )`)
 * and a `save_callback( WC_Product $product, array $values )` for a save of its own; without one,
 * each value is checked against its field and stored as product meta.
 *
 * The values travel with the product, in the `flexify_product_data` field of `wc/v3/products`, so
 * they are read and saved in the same request as the rest of the product.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\WooCommerce
 * @author MeuMouse.com
 */
class ProductDataPanels {

	/**
	 * Name of the field added to the product response.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const REST_FIELD = 'flexify_product_data';

	/**
	 * Field types the editor draws and this class knows how to store. Any other type is listed with a
	 * way to the classic editor, and never written.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const DRAWN_TYPES = array( 'text', 'email', 'url', 'tel', 'number', 'integer', 'date', 'textarea', 'checkbox', 'radio', 'select' );

	/**
	 * The panels of this request, built once: the product list asks for them once per product.
	 *
	 * @since 2.1.0
	 * @var array|null
	 */
	private static $panels = null;


	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'rest_api_init', array( $this, 'register_rest_field' ) );
		add_filter( 'flexify-dashboard/woocommerce/js-data', array( $this, 'add_panels' ) );
	}


	/**
	 * Add the panels to the store data of the WooCommerce pages, without values: those come with
	 * each product.
	 *
	 * @since 2.1.0
	 * @param array $data Store data.
	 * @return array
	 */
	public function add_panels( $data ) {
		if ( empty( $data['active'] ) || empty( $data['product_editor'] ) || ! current_user_can( 'edit_products' ) ) {
			return $data;
		}

		$data['product_data_panels'] = array_map( array( __CLASS__, 'to_schema' ), array_values( self::get_panels() ) );

		return $data;
	}


	/**
	 * Register the values field on the product response.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_rest_field() {
		if ( ! WooCommerce::is_active() ) {
			return;
		}

		register_rest_field(
			'product',
			self::REST_FIELD,
			array(
				'get_callback' => array( __CLASS__, 'rest_get' ),
				'update_callback' => array( __CLASS__, 'rest_update' ),
				'schema' => array(
					'description' => __( 'Values of the product data panels extensions describe to the plugin product editor, by panel and field.', 'flexify-dashboard' ),
					'type' => 'object',
					'context' => array( 'view', 'edit' ),
				),
			)
		);
	}


	/**
	 * The panels extensions describe, keyed by tab, each with what its tab says about it.
	 *
	 * @since 2.1.0
	 * @return array Tab key => { id, title, show, hide, columns, notices, groups, save_callback }.
	 */
	public static function get_panels() {
		if ( null !== self::$panels ) {
			return self::$panels;
		}

		/**
		 * Filter the product data panels the plugin product editor draws.
		 *
		 * @since 2.1.0
		 * @param array $panels Panels keyed by the key of their product data tab. See the class docs.
		 */
		$described = (array) apply_filters( 'flexify-dashboard/woocommerce/product-data-panels', array() );

		$core_tabs = array_fill_keys( WooCommerce::CORE_PRODUCT_DATA_TABS, array( 'label' => '' ) );
		$tabs = (array) apply_filters( 'woocommerce_product_data_tabs', $core_tabs ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound
		$panels = array();

		foreach ( $described as $key => $panel ) {
			$key = sanitize_key( $key );

			// A core tab is drawn by the editor itself, and a panel needs a tab to say what it is.
			if ( ! is_array( $panel ) || '' === $key || in_array( $key, WooCommerce::CORE_PRODUCT_DATA_TABS, true ) ) {
				continue;
			}

			$tab = isset( $tabs[ $key ] ) && is_array( $tabs[ $key ] ) ? $tabs[ $key ] : array();
			$normalized = self::normalize_panel( $key, $panel, $tab );

			if ( $normalized['groups'] ) {
				$panels[ $key ] = $normalized;
			}
		}

		self::$panels = $panels;

		return $panels;
	}


	/**
	 * A panel as the extension described it, made whole: title, types, notices and fields checked.
	 *
	 * @since 2.1.0
	 * @param string $key Tab key.
	 * @param array  $panel What the extension declared.
	 * @param array  $tab The tab, as `woocommerce_product_data_tabs` lists it.
	 * @return array
	 */
	private static function normalize_panel( $key, $panel, $tab ) {
		$types = self::tab_types( $tab['class'] ?? array() );
		$title = $panel['title'] ?? ( $tab['label'] ?? $key );

		// A panel with no tab of its own (fields an extension prints inside General) says itself
		// which types it belongs to.
		if ( isset( $panel['types'] ) && is_array( $panel['types'] ) ) {
			$types = array( 'show' => array_values( array_map( 'sanitize_key', $panel['types'] ) ), 'hide' => array() );
		}
		$groups = array();

		foreach ( (array) ( $panel['groups'] ?? array() ) as $index => $group ) {
			$fields = array();

			foreach ( (array) ( $group['fields'] ?? array() ) as $field ) {
				$field = self::normalize_field( $field );

				if ( $field ) {
					$fields[ $field['id'] ] = $field;
				}
			}

			if ( $fields ) {
				$groups[] = array(
					'id' => sanitize_key( $group['id'] ?? 'group-' . $index ),
					'title' => wp_strip_all_tags( (string) ( $group['title'] ?? '' ) ),
					'description' => wp_strip_all_tags( (string) ( $group['description'] ?? '' ) ),
					'show' => array_values( array_map( 'sanitize_key', (array) ( $group['types'] ?? array() ) ) ),
					'fields' => $fields,
				);
			}
		}

		return array(
			'id' => $key,
			'title' => wp_strip_all_tags( (string) $title ),
			'show' => $types['show'],
			'hide' => $types['hide'],
			'columns' => 2 === (int) ( $panel['columns'] ?? 1 ) ? 2 : 1,
			'notices' => self::normalize_notices( $panel['notices'] ?? array() ),
			'groups' => $groups,
			'save_callback' => isset( $panel['save_callback'] ) && is_callable( $panel['save_callback'] ) ? $panel['save_callback'] : null,
		);
	}


	/**
	 * The product types a tab shows and hides for, read from the classes WooCommerce's own script
	 * toggles it by (`show_if_simple`, `hide_if_grouped`).
	 *
	 * @since 2.1.0
	 * @param array|string $classes The tab's classes.
	 * @return array { show: string[], hide: string[] }
	 */
	private static function tab_types( $classes ) {
		$product_types = function_exists( 'wc_get_product_types' ) ? array_keys( wc_get_product_types() ) : array();
		$types = array( 'show' => array(), 'hide' => array() );

		foreach ( (array) $classes as $class ) {
			if ( ! preg_match( '/^(show|hide)_if_([a-z0-9_-]+)$/', (string) $class, $match ) ) {
				continue;
			}

			// `show_if_virtual` and the like follow a checkbox, not the type: the panel stays.
			if ( in_array( $match[2], $product_types, true ) ) {
				$types[ $match[1] ][] = $match[2];
			}
		}

		return $types;
	}


	/**
	 * A field checked: an id, a type and a label, the rest only when it makes sense.
	 *
	 * @since 2.1.0
	 * @param mixed $field What the extension declared.
	 * @return array|null Null for a field without an id.
	 */
	public static function normalize_field( $field ) {
		if ( ! is_array( $field ) || empty( $field['id'] ) || ! is_string( $field['id'] ) ) {
			return null;
		}

		$type = sanitize_key( $field['type'] ?? 'text' );

		return array(
			'id' => $field['id'],
			'type' => $type,
			'label' => wp_strip_all_tags( (string) ( $field['label'] ?? $field['id'] ) ),
			'description' => wp_strip_all_tags( (string) ( $field['description'] ?? '' ) ),
			'placeholder' => (string) ( $field['placeholder'] ?? '' ),
			'default' => $field['default'] ?? ( 'checkbox' === $type ? 'no' : '' ),
			'disabled' => ! empty( $field['disabled'] ),
			'options' => self::normalize_options( $field['options'] ?? array() ),
			'attributes' => array_intersect_key( $field, array_flip( array( 'min', 'max', 'step' ) ) ),
			'depends_on' => is_array( $field['depends_on'] ?? null ) ? $field['depends_on'] : array(),
		);
	}


	/**
	 * Choices as a list of `{ value, label }`, from `value => label` or from such a list.
	 *
	 * @since 2.1.0
	 * @param mixed $options Declared options.
	 * @return array
	 */
	private static function normalize_options( $options ) {
		$list = array();

		foreach ( (array) $options as $value => $label ) {
			if ( is_array( $label ) && array_key_exists( 'value', $label ) ) {
				$list[] = array( 'value' => (string) $label['value'], 'label' => wp_strip_all_tags( (string) ( $label['label'] ?? $label['value'] ) ) );
			} else {
				$list[] = array( 'value' => (string) $value, 'label' => wp_strip_all_tags( (string) $label ) );
			}
		}

		return $list;
	}


	/**
	 * Notices checked: a known tone, plain text and an optional link.
	 *
	 * @since 2.1.0
	 * @param mixed $notices Declared notices.
	 * @return array
	 */
	public static function normalize_notices( $notices ) {
		$list = array();

		foreach ( (array) $notices as $notice ) {
			if ( ! is_array( $notice ) || empty( $notice['message'] ) ) {
				continue;
			}

			$link = is_array( $notice['link'] ?? null ) && ! empty( $notice['link']['url'] ) ? array(
				'url' => esc_url_raw( (string) $notice['link']['url'] ),
				'label' => wp_strip_all_tags( (string) ( $notice['link']['label'] ?? $notice['link']['url'] ) ),
				'new_tab' => ! empty( $notice['link']['new_tab'] ),
			) : null;

			$list[] = array(
				'tone' => in_array( $notice['type'] ?? '', array( 'warning', 'error', 'success' ), true ) ? $notice['type'] : 'info',
				'message' => wp_strip_all_tags( (string) $notice['message'] ),
				'link' => $link,
			);
		}

		return $list;
	}


	/**
	 * A panel in the shape the editor's schema form draws: groups of settings fields.
	 *
	 * @since 2.1.0
	 * @param array $panel A normalized panel.
	 * @return array
	 */
	public static function to_schema( $panel ) {
		$groups = array();

		foreach ( $panel['groups'] as $group ) {
			$fields = array();

			foreach ( $group['fields'] as $field ) {
				$fields[] = array(
					'id' => $field['id'],
					'label' => $field['label'],
					'type' => $field['type'],
					'description' => $field['description'],
					'value' => self::to_form_value( $field, $field['default'] ),
					'save' => array( 'adapter' => 'form_post' ),
					'options' => $field['options'],
					'customAttributes' => $field['attributes'],
					'visibility' => self::visibility( $field, $panel ),
					'placeholder' => $field['placeholder'],
					'disabled' => $field['disabled'],
					'drawn' => in_array( $field['type'], self::DRAWN_TYPES, true ),
				);
			}

			$groups[] = array(
				'id' => $group['id'],
				'title' => $group['title'],
				'description' => $group['description'],
				// Order panels come through here too, and have neither group types nor columns.
				'show' => $group['show'] ?? array(),
				'fields' => $fields,
			);
		}

		return array(
			'id' => $panel['id'],
			'title' => $panel['title'],
			'show' => $panel['show'],
			'hide' => $panel['hide'],
			'columns' => $panel['columns'] ?? 1,
			'notices' => $panel['notices'],
			'groups' => $groups,
		);
	}


	/**
	 * The rule that shows a field, in the form's terms. A checkbox holds a boolean in the form, so a
	 * `yes` or `no` it depends on becomes one.
	 *
	 * @since 2.1.0
	 * @param array $field A normalized field.
	 * @param array $panel Its panel.
	 * @return array|null
	 */
	private static function visibility( $field, $panel ) {
		if ( ! $field['depends_on'] ) {
			return null;
		}

		// The form follows one field; an extension that needs more nests them, each on the one before.
		$controller = (string) array_key_first( $field['depends_on'] );
		$expected = $field['depends_on'][ $controller ];
		$target = self::find_field( $panel, $controller );

		if ( $target ) {
			$expected = is_array( $expected )
				? array_map( fn( $value ) => self::to_form_value( $target, $value ), $expected )
				: self::to_form_value( $target, $expected );
		}

		return array( 'controller' => $controller, 'value' => $expected );
	}


	/**
	 * A field of a panel, by id.
	 *
	 * @since 2.1.0
	 * @param array  $panel A normalized panel.
	 * @param string $id Field id.
	 * @return array|null
	 */
	private static function find_field( $panel, $id ) {
		foreach ( $panel['groups'] as $group ) {
			if ( isset( $group['fields'][ $id ] ) ) {
				return $group['fields'][ $id ];
			}
		}

		return null;
	}


	/**
	 * A stored value as the form holds it: a boolean for a checkbox, text for the rest. A select whose
	 * value is not among its choices shows the first one, as the classic box does.
	 *
	 * @since 2.1.0
	 * @param array $field A normalized field.
	 * @param mixed $value Stored value.
	 * @return mixed
	 */
	private static function to_form_value( $field, $value ) {
		if ( 'checkbox' === $field['type'] ) {
			return function_exists( 'wc_string_to_bool' ) ? wc_string_to_bool( $value ) : in_array( $value, array( true, 1, '1', 'yes', 'on' ), true );
		}

		$value = is_scalar( $value ) ? (string) $value : '';

		if ( 'select' === $field['type'] && $field['options'] && '' === $value && ! in_array( '', array_column( $field['options'], 'value' ), true ) ) {
			return $field['options'][0]['value'];
		}

		return $value;
	}


	/**
	 * The values of every panel for a product, for the REST response.
	 *
	 * @since 2.1.0
	 * @param array           $data The product as the response has it so far.
	 * @param string          $field_name Field name.
	 * @param WP_REST_Request $request Request.
	 * @return array|null Null when there are no panels or the user cannot edit the product.
	 */
	public static function rest_get( $data, $field_name, $request ) {
		$product_id = absint( $data['id'] ?? 0 );

		if ( ! $product_id || ! current_user_can( 'edit_post', $product_id ) ) {
			return null;
		}

		$panels = self::get_panels();

		if ( ! $panels ) {
			return null;
		}

		$values = array();

		foreach ( $panels as $key => $panel ) {
			foreach ( $panel['groups'] as $group ) {
				foreach ( $group['fields'] as $id => $field ) {
					$stored = metadata_exists( 'post', $product_id, $id ) ? get_post_meta( $product_id, $id, true ) : $field['default'];

					$values[ $key ][ $id ] = self::to_form_value( $field, $stored );
				}
			}
		}

		return $values;
	}


	/**
	 * Save the values sent with a product. Only fields the request carries are written, so a panel
	 * the editor left alone stays as it was.
	 *
	 * @since 2.1.0
	 * @param mixed           $value Values by panel and field.
	 * @param WC_Product      $product The product, already saved.
	 * @param string          $field_name Field name.
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error
	 */
	public static function rest_update( $value, $product, $field_name, $request ) {
		if ( ! is_array( $value ) || ! $product instanceof WC_Product ) {
			return true;
		}

		if ( ! current_user_can( 'edit_post', $product->get_id() ) ) {
			return new WP_Error( 'flexify_dashboard_cannot_edit', __( 'Sorry, you are not allowed to edit this product.', 'flexify-dashboard' ), array( 'status' => rest_authorization_required_code() ) );
		}

		$panels = self::get_panels();
		$written = false;

		foreach ( $value as $key => $submitted ) {
			if ( ! isset( $panels[ $key ] ) || ! is_array( $submitted ) ) {
				continue;
			}

			$clean = self::clean_values( $panels[ $key ], $submitted );

			if ( ! $clean ) {
				continue;
			}

			if ( $panels[ $key ]['save_callback'] ) {
				call_user_func( $panels[ $key ]['save_callback'], $product, $clean );
			} else {
				foreach ( $clean as $id => $stored ) {
					$product->update_meta_data( $id, $stored );
				}

				$product->save_meta_data();
			}

			$written = true;
		}

		if ( $written ) {
			wc_delete_product_transients( $product->get_id() );
		}

		return true;
	}


	/**
	 * The values of a panel that can be stored, as the classic box would post them: `yes` or `no`
	 * for a checkbox, a listed choice for a select, a number or nothing for a number. A disabled
	 * field, a field of a type the editor does not draw and a value that fails its field are dropped.
	 *
	 * @since 2.1.0
	 * @param array $panel A normalized panel.
	 * @param array $submitted Values sent, by field id.
	 * @return array Field id => value to store.
	 */
	private static function clean_values( $panel, $submitted ) {
		$clean = array();

		foreach ( $submitted as $id => $raw ) {
			$field = self::find_field( $panel, (string) $id );

			if ( ! $field || $field['disabled'] || ! in_array( $field['type'], self::DRAWN_TYPES, true ) ) {
				continue;
			}

			if ( 'checkbox' === $field['type'] ) {
				$clean[ $field['id'] ] = wc_string_to_bool( $raw ) ? 'yes' : 'no';
				continue;
			}

			if ( ! is_scalar( $raw ) && null !== $raw ) {
				continue;
			}

			$raw = (string) $raw;

			switch ( $field['type'] ) {
				case 'select':
				case 'radio':
					if ( in_array( $raw, array_column( $field['options'], 'value' ), true ) ) {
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
