<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\WooCommerce;

use Automattic\WooCommerce\Admin\Settings\LegacySettingsPageAdapter;

defined('ABSPATH') || exit;

/**
 * Class StoreSettings
 *
 * WooCommerce → Settings as data: the tabs and sections, a section's fields as the schema
 * WooCommerce itself builds (`LegacySettingsPageAdapter`, public since 10.9), and saving a section
 * the way the native form does, so the extensions listening to the save still hear it.
 *
 * Everything here runs inside an admin request (the settings page, or admin-ajax for saving): many
 * extensions only register their tab when `is_admin()`, and a REST route would silently answer
 * without them.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\WooCommerce
 * @author MeuMouse.com
 */
class StoreSettings {

	/**
	 * Nonce action of the save request.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const NONCE = 'flexify-dashboard-wc-settings';

	/**
	 * Field types the panel draws. Anything else is shown as "edit in the classic screen".
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const DRAWN_TYPES = array(
		'text',
		'email',
		'url',
		'tel',
		'password',
		'number',
		'integer',
		'textarea',
		'checkbox',
		'radio',
		'select',
		'array',
		'date',
		'time',
		'datetime-local',
		'info',
		'color',
		'hidden',
		'relative_date_selector',
	);

	/**
	 * Screens the panel draws itself instead of from the schema, by `tab/section` (or by tab, for
	 * every section of it). The value is the view the app mounts. A section missing here and not
	 * drawable from its schema stays with WooCommerce.
	 *
	 * @since 2.1.0
	 * @var array
	 */
	const CUSTOM_VIEWS = array(
		'site-visibility' => 'site-visibility',
		'shipping/' => 'shipping-zones',
		'shipping/classes' => 'shipping-classes',
		'shipping/pickup_location' => 'pickup-location',
		'checkout' => 'payments',
		'tax/' => 'tax-options',
		'tax' => 'tax-rates',
		'email' => 'emails',
		'advanced/keys' => 'api-keys',
		'advanced/webhooks' => 'webhooks',
	);

	/**
	 * Views that draw the section's schema form, alone or with something of their own beside it.
	 * They get the schema on the page and save through the schema.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const SCHEMA_VIEWS = array( 'schema', 'tax-options', 'emails' );

	/**
	 * Field types of e-mail and extension settings that are another drawn type under a name of their
	 * own: the panel draws them as that type.
	 *
	 * @since 2.1.0
	 * @var array
	 */
	const TYPE_ALIASES = array(
		'email_image_url' => 'url',
		'email_font_family' => 'select',
	);

	/**
	 * Field types that are part of WooCommerce's own page (buttons, previews, palette pickers that
	 * write other fields) and hold no setting: they are neither drawn nor saved.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const PAGE_ONLY_TYPES = array( 'email_color_palette', 'previewing_new_templates', 'email_improvements_button', 'slotfill_placeholder' );

	/**
	 * Tabs and sections that stay with WooCommerce even when they have fields: they are apps of
	 * their own (Point of Sale, Blueprint), or lists the native screen manages (API keys, webhooks).
	 *
	 * @since 2.1.0
	 * @var array Tab => sections ('*' for the whole tab).
	 */
	const NATIVE = array(
		'advanced' => array( 'woocommerce_com', 'blueprint' ),
	);


	/**
	 * The WooCommerce settings pages, loaded the way the settings screen loads them.
	 *
	 * @since 2.1.0
	 * @return \WC_Settings_Page[] By tab id.
	 */
	public static function get_pages() {
		if ( ! WooCommerce::is_active() ) {
			return array();
		}

		include_once WC_ABSPATH . 'includes/admin/class-wc-admin-settings.php';

		$pages = array();

		foreach ( \WC_Admin_Settings::get_settings_pages() as $page ) {
			if ( $page instanceof \WC_Settings_Page ) {
				$pages[ $page->get_id() ] = $page;
			}
		}

		return $pages;
	}


	/**
	 * The tabs, in the order and with the labels WooCommerce shows them.
	 *
	 * @since 2.1.0
	 * @return array List of `id`, `label`, `url`.
	 */
	public static function get_tabs() {
		self::get_pages();

		$tabs = array();

		// phpcs:ignore WooCommerce.Commenting.CommentHooks.MissingHookComment -- WooCommerce's own filter.
		foreach ( (array) apply_filters( 'woocommerce_settings_tabs_array', array() ) as $id => $label ) {
			$tabs[] = array(
				'id' => (string) $id,
				'label' => self::plain( $label ),
				'url' => self::get_url( (string) $id ),
			);
		}

		return $tabs;
	}


	/**
	 * The sections of a tab.
	 *
	 * @since 2.1.0
	 * @param string $tab Tab id.
	 * @return array List of `id`, `label`, `url`.
	 */
	public static function get_sections( $tab ) {
		$pages = self::get_pages();

		if ( ! isset( $pages[ $tab ] ) ) {
			return array();
		}

		$sections = array();

		foreach ( (array) $pages[ $tab ]->get_sections() as $id => $label ) {
			$sections[] = array(
				'id' => (string) $id,
				'label' => self::plain( $label ),
				'url' => self::get_url( $tab, (string) $id ),
			);
		}

		return $sections;
	}


	/**
	 * A label as text: WooCommerce's labels carry HTML entities (`Accounts &amp; Privacy`) and,
	 * from extensions, sometimes tags.
	 *
	 * @since 2.1.0
	 * @param mixed $label Label.
	 * @return string
	 */
	private static function plain( $label ) {
		return html_entity_decode( wp_strip_all_tags( (string) $label ), ENT_QUOTES, 'UTF-8' );
	}


	/**
	 * URL of a settings tab and section.
	 *
	 * @since 2.1.0
	 * @param string $tab Tab id.
	 * @param string $section Section id.
	 * @param bool   $classic Whether to ask for WooCommerce's own screen.
	 * @return string
	 */
	public static function get_url( $tab, $section = '', $classic = false ) {
		$args = array(
			'page' => 'wc-settings',
			'tab' => $tab,
		);

		if ( '' !== $section ) {
			$args['section'] = $section;
		}

		if ( $classic ) {
			$args['fd_classic'] = 1;
		}

		return add_query_arg( $args, admin_url( 'admin.php' ) );
	}


	/**
	 * The schema of a section, as WooCommerce builds it, with each field marked as drawn or not.
	 *
	 * Groups become a list in their order; empty ones (a title with nothing under it) are left out.
	 *
	 * @since 2.1.0
	 * @param string $tab Tab id.
	 * @param string $section Section id.
	 * @return array|null `groups` (`id`, `title`, `description`, `fields`), or null when WooCommerce
	 *                    cannot describe the section.
	 */
	public static function get_schema( $tab, $section ) {
		$pages = self::get_pages();

		if ( ! isset( $pages[ $tab ] ) || ! class_exists( LegacySettingsPageAdapter::class ) ) {
			return null;
		}

		try {
			$schema = ( new LegacySettingsPageAdapter( $pages[ $tab ] ) )->get_schema( $section );
		} catch ( \Throwable $error ) {
			return null;
		}

		/**
		 * Filter the settings field types the panel draws. A type added here needs a control
		 * registered on the Vue side (`registerSettingsControl()`).
		 *
		 * @since 2.1.0
		 * @param string[] $types Field types.
		 */
		$drawn = (array) apply_filters( 'flexify-dashboard/woocommerce/settings-drawn-types', self::DRAWN_TYPES );
		$groups = array();

		foreach ( (array) ( $schema['groups'] ?? array() ) as $group ) {
			$fields = array();

			foreach ( (array) ( $group['fields'] ?? array() ) as $field ) {
				$type = (string) ( $field['type'] ?? '' );

				if ( in_array( $type, self::PAGE_ONLY_TYPES, true ) ) {
					continue;
				}

				if ( isset( self::TYPE_ALIASES[ $type ] ) ) {
					$field['type'] = self::TYPE_ALIASES[ $type ];
				}

				$field['drawn'] = in_array( $field['type'], $drawn, true );
				$fields[] = $field;
			}

			if ( empty( $fields ) ) {
				continue;
			}

			$groups[] = array(
				'id' => (string) ( $group['id'] ?? '' ),
				'title' => self::plain( $group['title'] ?? '' ),
				'description' => wp_kses_post( (string) ( $group['description'] ?? '' ) ),
				'fields' => $fields,
			);
		}

		return array( 'groups' => $groups );
	}


	/**
	 * How the panel shows a section: a view of its own, the schema form, or not at all (WooCommerce
	 * keeps it).
	 *
	 * @since 2.1.0
	 * @param string $tab Tab id.
	 * @param string $section Section id.
	 * @return string `schema`, a custom view name, or '' for native.
	 */
	public static function get_view( $tab, $section ) {
		/**
		 * Filter the tabs and sections that stay on WooCommerce's own screen.
		 *
		 * @since 2.1.0
		 * @param array $native Tab => list of sections, '*' for every section.
		 */
		$native = (array) apply_filters( 'flexify-dashboard/woocommerce/settings-native', self::NATIVE );

		if ( isset( $native[ $tab ] ) && ( in_array( '*', (array) $native[ $tab ], true ) || in_array( $section, (array) $native[ $tab ], true ) ) ) {
			return '';
		}

		if ( isset( self::CUSTOM_VIEWS[ $tab . '/' . $section ] ) ) {
			return self::CUSTOM_VIEWS[ $tab . '/' . $section ];
		}

		if ( isset( self::CUSTOM_VIEWS[ $tab ] ) ) {
			return self::CUSTOM_VIEWS[ $tab ];
		}

		$schema = self::get_schema( $tab, $section );

		if ( ! $schema ) {
			return '';
		}

		foreach ( $schema['groups'] as $group ) {
			foreach ( $group['fields'] as $field ) {
				if ( $field['drawn'] && 'hidden' !== $field['type'] ) {
					return 'schema';
				}
			}
		}

		return '';
	}


	/**
	 * Everything the settings screen starts from, printed on the page.
	 *
	 * @since 2.1.0
	 * @param string $tab Tab id.
	 * @param string $section Section id.
	 * @param string $view The view `get_view()` chose.
	 * @return array
	 */
	public static function get_boot( $tab, $section, $view ) {
		return array(
			'tab' => $tab,
			'section' => $section,
			'view' => $view,
			'tabs' => self::get_tabs(),
			'sections' => self::get_sections( $tab ),
			'schema' => in_array( $view, self::SCHEMA_VIEWS, true ) ? self::get_schema( $tab, $section ) : null,
			'values' => self::get_view_values( $view ),
			'classic_url' => self::get_url( $tab, $section, true ),
			// WooCommerce links to a zone with `zone_id` (a number, or `new`); the view opens it.
			'zone' => isset( $_GET['zone_id'] ) ? sanitize_key( wp_unslash( $_GET['zone_id'] ) ) : '', // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			// A payments section names a gateway (`section=bacs`, or its class name); the view opens it.
			'gateway' => 'checkout' === $tab ? self::get_gateway_id( $section ) : '',
			// An e-mail section names the e-mail by its class (`wc_email_new_order`); the view opens it.
			'email' => 'email' === $tab ? self::get_email_id( $section ) : '',
			'ajax_url' => admin_url( 'admin-ajax.php' ),
			'nonce' => wp_create_nonce( self::NONCE ),
		);
	}


	/**
	 * The payment gateway a payments section names: WooCommerce links to a gateway by its id or
	 * by its class name, lowercased.
	 *
	 * @since 2.1.0
	 * @param string $section Section id.
	 * @return string Gateway id, or '' for the list (`''`, `main`, `offline`) or an unknown name.
	 */
	public static function get_gateway_id( $section ) {
		if ( in_array( $section, array( '', 'main', 'offline' ), true ) || ! WC()->payment_gateways() ) {
			return '';
		}

		foreach ( WC()->payment_gateways()->payment_gateways() as $gateway ) {
			if ( strtolower( $gateway->id ) === $section || strtolower( get_class( $gateway ) ) === $section ) {
				return (string) $gateway->id;
			}
		}

		return '';
	}


	/**
	 * The e-mail an e-mails section names: WooCommerce links to it by its class name, lowercased.
	 *
	 * @since 2.1.0
	 * @param string $section Section id.
	 * @return string E-mail id, or ''.
	 */
	public static function get_email_id( $section ) {
		if ( '' === $section ) {
			return '';
		}

		foreach ( WC()->mailer()->get_emails() as $email ) {
			if ( strtolower( get_class( $email ) ) === $section || $email->id === $section ) {
				return (string) $email->id;
			}
		}

		return '';
	}


	/**
	 * The store's e-mails for the e-mails view, and what its preview needs.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	private static function get_emails() {
		$emails = array();

		foreach ( WC()->mailer()->get_emails() as $email ) {
			$emails[] = array(
				'id' => (string) $email->id,
				'class' => get_class( $email ),
				'title' => self::plain( $email->get_title() ),
				'description' => self::plain( $email->get_description() ),
				'enabled' => $email->is_enabled(),
				'manual' => $email->is_manual(),
				'customer' => $email->is_customer_email(),
				'recipient' => $email->is_customer_email() ? '' : (string) $email->get_recipient(),
			);
		}

		return array(
			'emails' => $emails,
			'preview_url' => wp_nonce_url( admin_url( '?preview_woocommerce_mail=true' ), 'preview-mail' ),
			// The nonce WooCommerce's preview routes check (`EmailPreviewRestController::NONCE_KEY`).
			'preview_nonce' => wp_create_nonce( 'email-preview-nonce' ),
			'block_editor' => WooCommerce::get_enabled_features()['block_email_editor'] ?? false,
		);
	}


	/**
	 * Values of a custom view that are not settings fields.
	 *
	 * @since 2.1.0
	 * @param string $view View name.
	 * @return array|null
	 */
	private static function get_view_values( $view ) {
		if ( 'emails' === $view ) {
			return self::get_emails();
		}

		if ( 'site-visibility' !== $view ) {
			return null;
		}

		$share_key = (string) get_option( 'woocommerce_share_key', '' );

		return array(
			'coming_soon' => 'yes' === get_option( 'woocommerce_coming_soon', 'no' ),
			'store_pages_only' => 'yes' === get_option( 'woocommerce_store_pages_only', 'no' ),
			'private_link' => 'yes' === get_option( 'woocommerce_private_link', 'no' ),
			'share_url' => '' !== $share_key ? add_query_arg( 'woo-share', $share_key, home_url( '/' ) ) : '',
		);
	}


	/**
	 * Save a section the way WooCommerce's form does.
	 *
	 * The values are put in `$_POST` under the names the form would have used and the native save
	 * runs: `woocommerce_settings_save_{tab}` (the page saves its section) and the
	 * `woocommerce_update_options_*` actions, which extensions answer by reading `$_POST`.
	 *
	 * @since 2.1.0
	 * @param string $tab Tab id.
	 * @param string $section Section id.
	 * @param array  $values Field id => value, as the panel holds them.
	 * @return array `errors` and `messages` WooCommerce reported.
	 */
	public static function save( $tab, $section, array $values ) {
		global $current_tab, $current_section;

		$schema = self::get_schema( $tab, $section );
		$post = array();

		foreach ( (array) ( $schema['groups'] ?? array() ) as $group ) {
			foreach ( $group['fields'] as $field ) {
				$save = (array) ( $field['save'] ?? array() );

				/*
				 * A `{ number, unit }` pair cannot go through the schema's scalar save, so an extension
				 * may mark it as not saved and leave it to WooCommerce's relative date control, which
				 * posts the pair itself (Subscriptions does, for its reminder timing). This form is
				 * that control here; without it the native save finds nothing and stores an empty number.
				 */
				if ( 'relative_date_selector' === ( $field['type'] ?? '' ) && 'none' === ( $save['adapter'] ?? '' ) ) {
					$save = array( 'adapter' => 'form_post', 'name' => $field['id'] );
				}

				if ( 'form_post' !== ( $save['adapter'] ?? '' ) || ! array_key_exists( $field['id'], $values ) ) {
					continue;
				}

				self::set_posted( $post, (string) ( $save['name'] ?? $field['id'] ), self::to_form_value( $values[ $field['id'] ], (string) $field['type'] ) );
			}
		}

		/**
		 * Filter the form fields a settings save posts, for what the native page prints besides the
		 * settings: a nonce of the extension's own that its save handler checks, say. The panel's
		 * request has passed its own nonce and capability check by now.
		 *
		 * @since 2.1.0
		 * @param array  $post    Field name => value, as the form would post them.
		 * @param string $tab     Tab id.
		 * @param string $section Section id.
		 */
		$post = (array) apply_filters( 'flexify-dashboard/woocommerce/settings-save-fields', $post, $tab, $section );

		$current_tab = $tab; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- WooCommerce reads them.
		$current_section = $section; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited

		$_GET['tab'] = $tab;
		$_GET['section'] = $section;
		$_POST = wp_slash( $post ); // phpcs:ignore WordPress.Security.NonceVerification.Missing -- built here, after our own nonce check.
		$_POST['save'] = 'save';
		$_REQUEST = array_merge( $_GET, $_POST );
		$_REQUEST['_wpnonce'] = wp_create_nonce( 'woocommerce-settings' );

		\WC_Admin_Settings::save();

		return array(
			'errors' => self::read_settings_notes( 'errors' ),
			'messages' => self::read_settings_notes( 'messages' ),
		);
	}


	/**
	 * Save the site visibility view, which WooCommerce draws with a React slot and no fields.
	 *
	 * @since 2.1.0
	 * @param array $values `coming_soon`, `store_pages_only`, `private_link` as booleans.
	 * @return void
	 */
	public static function save_site_visibility( array $values ) {
		foreach ( array( 'coming_soon', 'store_pages_only', 'private_link' ) as $key ) {
			if ( array_key_exists( $key, $values ) ) {
				update_option( 'woocommerce_' . $key, rest_sanitize_boolean( $values[ $key ] ) ? 'yes' : 'no' );
			}
		}
	}


	/**
	 * The value as the native form posts it.
	 *
	 * @since 2.1.0
	 * @param mixed  $value The value the panel holds.
	 * @param string $type Field type.
	 * @return mixed
	 */
	private static function to_form_value( $value, $type ) {
		if ( 'checkbox' === $type ) {
			return rest_sanitize_boolean( $value ) ? 'yes' : 'no';
		}

		if ( 'array' === $type ) {
			return array_map( 'strval', array_values( (array) $value ) );
		}

		if ( 'relative_date_selector' === $type ) {
			$value = (array) $value;

			return array(
				'number' => isset( $value['number'] ) ? (string) $value['number'] : '',
				'unit' => isset( $value['unit'] ) ? (string) $value['unit'] : 'days',
			);
		}

		return is_scalar( $value ) || null === $value ? (string) $value : '';
	}


	/**
	 * Put a value where a form field name puts it: `name` or `name[key]`.
	 *
	 * @since 2.1.0
	 * @param array  $post The posted data being built.
	 * @param string $name Field name.
	 * @param mixed  $value Value.
	 * @return void
	 */
	private static function set_posted( array &$post, $name, $value ) {
		if ( preg_match( '/^([^\[\]]+)\[([^\[\]]+)\]$/', $name, $parts ) ) {
			$post[ $parts[1] ][ $parts[2] ] = $value;

			return;
		}

		$post[ $name ] = $value;
	}


	/**
	 * What the save reported. WooCommerce keeps it in private statics meant for the page it was
	 * about to print; there is no getter, so it is read by reflection and the queue is emptied.
	 *
	 * @since 2.1.0
	 * @param string $property `errors` or `messages`.
	 * @return string[]
	 */
	private static function read_settings_notes( $property ) {
		try {
			$reflection = new \ReflectionProperty( \WC_Admin_Settings::class, $property );
			$reflection->setAccessible( true );
			$notes = (array) $reflection->getValue();
			$reflection->setValue( null, array() );
		} catch ( \ReflectionException $error ) {
			return array();
		}

		return array_values( array_map( 'wp_strip_all_tags', array_map( 'strval', $notes ) ) );
	}
}
