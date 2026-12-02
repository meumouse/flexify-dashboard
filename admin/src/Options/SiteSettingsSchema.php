<?php

namespace MeuMouse\Flexify_Dashboard\Options;

use MeuMouse\Flexify_Dashboard\Options\SiteScreens\Discussion;
use MeuMouse\Flexify_Dashboard\Options\SiteScreens\Media;
use MeuMouse\Flexify_Dashboard\Options\SiteScreens\Permalinks;
use MeuMouse\Flexify_Dashboard\Options\SiteScreens\Privacy;

defined('ABSPATH') || exit;

/**
 * Class SiteSettingsSchema
 *
 * The WordPress settings screens (Settings → General, Writing, Reading…) described as data: groups
 * of fields, each with its current value, and the save that stores them.
 *
 * WordPress has no schema for these screens: each `options-*.php` is hand-written markup, and
 * `wp/v2/settings` publishes about twenty of the options. So the screens are declared here, with
 * the labels of core (default text domain, already translated), and saved through `update_option()`
 * — which runs `sanitize_option()`, the same function `options.php` relies on. The options that do
 * more than store a value (address, e-mail, language, time zone) are handled one by one in `save()`.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Options
 * @author MeuMouse.com
 */
class SiteSettingsSchema {

	/**
	 * The screens, in menu order: id => native file.
	 *
	 * @since 2.1.0
	 * @var array<string, string>
	 */
	public const SCREENS = array(
		'general'    => 'options-general.php',
		'writing'    => 'options-writing.php',
		'reading'    => 'options-reading.php',
		'discussion' => 'options-discussion.php',
		'media'      => 'options-media.php',
		'permalink'  => 'options-permalink.php',
		'privacy'    => 'options-privacy.php',
	);

	/**
	 * The screens declared in a class of their own: id => class with `groups()`, and `save()` when
	 * storing the screen is more than storing its options.
	 *
	 * @since 2.1.0
	 * @var array<string, string>
	 */
	private const BUILDERS = array(
		'discussion' => Discussion::class,
		'media'      => Media::class,
		'permalink'  => Permalinks::class,
		'privacy'    => Privacy::class,
	);


	/**
	 * Capability a screen asks for.
	 *
	 * @since 2.1.0
	 * @param string $screen Screen id.
	 * @return string
	 */
	public static function get_capability( $screen ) {
		return 'privacy' === $screen ? 'manage_privacy_options' : 'manage_options';
	}


	/**
	 * The screens the current user may open, as navigation.
	 *
	 * @since 2.1.0
	 * @return array[] Each with `id`, `label` and `url`.
	 */
	public static function get_tabs() {
		// phpcs:disable WordPress.WP.I18n.MissingArgDomain -- labels of core, translated by core.
		$labels = array(
			'general'    => _x( 'General', 'settings screen' ),
			'writing'    => __( 'Writing' ),
			'reading'    => __( 'Reading' ),
			'discussion' => __( 'Discussion' ),
			'media'      => __( 'Media' ),
			'permalink'  => __( 'Permalinks' ),
			'privacy'    => __( 'Privacy' ),
		);
		// phpcs:enable

		$tabs = array();

		foreach ( self::SCREENS as $id => $file ) {
			if ( current_user_can( self::get_capability( $id ) ) ) {
				$tabs[] = array(
					'id'    => $id,
					'label' => $labels[ $id ],
					'url'   => admin_url( $file ),
				);
			}
		}

		return $tabs;
	}


	/**
	 * What a screen starts from: its schema and the navigation around it.
	 *
	 * @since 2.1.0
	 * @param string $screen Screen id.
	 * @return array
	 */
	public static function get_boot( $screen ) {
		$boot = array(
			'screen' => $screen,
			'tabs'   => self::get_tabs(),
			'schema' => self::get_schema( $screen ),
		);

		if ( 'privacy' === $screen ) {
			$boot['privacy_page'] = Privacy::get_page();
		}

		return $boot;
	}


	/**
	 * The schema of a screen.
	 *
	 * @since 2.1.0
	 * @param string $screen Screen id.
	 * @return array { @type array[] $groups Groups, each with `id`, `title`, `description`, `fields`. }
	 */
	public static function get_schema( $screen ) {
		$groups = array();

		if ( isset( self::BUILDERS[ $screen ] ) ) {
			$groups = call_user_func( array( self::BUILDERS[ $screen ], 'groups' ) );
		} elseif ( isset( self::SCREENS[ $screen ] ) ) {
			$groups = call_user_func( array( __CLASS__, $screen . '_groups' ) );
		}

		// A group every field of which does not apply to this site is not drawn.
		$groups = array_values(
			array_filter(
				$groups,
				function ( $group ) {
					return ! empty( $group['fields'] );
				}
			)
		);

		return array( 'groups' => $groups );
	}


	/**
	 * Ids of the fields of a screen that can be saved.
	 *
	 * @since 2.1.0
	 * @param string $screen Screen id.
	 * @return array<string, array> Field id => field.
	 */
	public static function get_fields( $screen ) {
		$fields = array();

		foreach ( self::get_schema( $screen )['groups'] as $group ) {
			foreach ( $group['fields'] as $field ) {
				if ( 'info' !== $field['type'] && empty( $field['disabled'] ) ) {
					$fields[ $field['id'] ] = $field;
				}
			}
		}

		return $fields;
	}


	/**
	 * Store the values of a screen.
	 *
	 * Only fields of the screen's schema are stored; anything else in `$values` is ignored. A value
	 * WordPress refuses keeps what was stored and comes back as an error of its field.
	 *
	 * @since 2.1.0
	 * @param string $screen Screen id.
	 * @param array  $values Field id => value.
	 * @return array {
	 *     @type array<string, string> $errors Field id => message.
	 *     @type bool                  $reload Whether the page must load again (the language changed).
	 * }
	 */
	public static function save( $screen, array $values ) {
		// `sanitize_option()` reports a refused value through `add_settings_error()`, an admin function.
		require_once ABSPATH . 'wp-admin/includes/template.php';

		$errors = array();
		$reload = false;
		$fields = self::get_fields( $screen );

		// A screen that is stored as a whole (the permalinks) takes the values of its own fields.
		if ( isset( self::BUILDERS[ $screen ] ) && method_exists( self::BUILDERS[ $screen ], 'save' ) ) {
			$errors = call_user_func( array( self::BUILDERS[ $screen ], 'save' ), array_intersect_key( $values, $fields ) );
			$fields = array();
		}

		foreach ( $fields as $id => $field ) {
			if ( ! array_key_exists( $id, $values ) ) {
				continue;
			}

			$value = self::to_stored( $field, $values[ $id ] );

			switch ( $id ) {
				case 'new_admin_email':
					$error = self::save_admin_email( (string) $value );
					break;

				case 'WPLANG':
					$error = self::save_language( (string) $value );
					$reload = $reload || ( '' === $error && get_option( 'WPLANG' ) !== $field['value'] );
					break;

				case 'timezone_string':
					$error = self::save_timezone( (string) $value );
					break;

				case 'blog_public':
					// The field asks the opposite of what the option stores.
					update_option( 'blog_public', $value ? '0' : '1' );
					$error = '';
					break;

				default:
					update_option( $id, $value );
					$error = '';
			}

			if ( '' !== $error ) {
				$errors[ $id ] = $error;
			}
		}

		foreach ( get_settings_errors() as $problem ) {
			if ( 'error' === $problem['type'] && ! isset( $errors[ $problem['setting'] ] ) ) {
				$errors[ $problem['setting'] ] = wp_strip_all_tags( $problem['message'] );
			}
		}

		return array(
			'errors' => $errors,
			'reload' => $reload,
		);
	}


	/**
	 * A value as the form sent it, in the form the option is stored.
	 *
	 * @since 2.1.0
	 * @param array $field The field.
	 * @param mixed $value The value sent.
	 * @return mixed
	 */
	private static function to_stored( array $field, $value ) {
		switch ( $field['type'] ) {
			case 'checkbox':
				// Some options store two words ("open", "closed") instead of 1 or nothing.
				if ( isset( $field['states'] ) ) {
					return $field['states'][ $value ? 0 : 1 ];
				}

				return $value ? '1' : '0';

			case 'integer':
				return absint( $value );

			case 'image':
				return absint( is_array( $value ) ? ( $value['id'] ?? 0 ) : $value );

			case 'textarea':
				return sanitize_textarea_field( (string) $value );

			default:
				return is_scalar( $value ) ? sanitize_text_field( (string) $value ) : '';
		}
	}


	/**
	 * Ask for the administration e-mail to change. WordPress does not change it at once: it stores
	 * the request and mails a confirmation link to the new address.
	 *
	 * @since 2.1.0
	 * @param string $email The address asked for.
	 * @return string An error message, or '' when done.
	 */
	private static function save_admin_email( $email ) {
		$current = (string) get_option( 'admin_email' );

		// Back to the current address: the pending request, if any, is dropped.
		if ( strtolower( $email ) === strtolower( $current ) ) {
			delete_option( 'adminhash' );
			delete_option( 'new_admin_email' );

			return '';
		}

		if ( ! is_email( $email ) ) {
			return __( 'The e-mail address is not valid.', 'flexify-dashboard' );
		}

		if ( $email === get_option( 'new_admin_email' ) ) {
			return '';
		}

		// The hook that sends the confirmation is only registered inside wp-admin.
		require_once ABSPATH . 'wp-admin/includes/misc.php';

		if ( ! has_action( 'update_option_new_admin_email', 'update_option_new_admin_email' ) ) {
			add_action( 'add_option_new_admin_email', 'update_option_new_admin_email', 10, 2 );
			add_action( 'update_option_new_admin_email', 'update_option_new_admin_email', 10, 2 );
		}

		update_option( 'new_admin_email', $email );

		return '';
	}


	/**
	 * Change the site language, installing its pack first when it is not on the site yet.
	 *
	 * @since 2.1.0
	 * @param string $locale Locale, or '' for English (United States).
	 * @return string An error message, or '' when done.
	 */
	private static function save_language( $locale ) {
		if ( '' !== $locale && ! in_array( $locale, get_available_languages(), true ) ) {
			require_once ABSPATH . 'wp-admin/includes/file.php';
			require_once ABSPATH . 'wp-admin/includes/translation-install.php';

			if ( ! current_user_can( 'install_languages' ) || ! wp_can_install_language_pack() ) {
				return __( 'This language is not installed, and this site cannot install it.', 'flexify-dashboard' );
			}

			if ( ! wp_download_language_pack( $locale ) ) {
				return __( 'The language pack could not be downloaded.', 'flexify-dashboard' );
			}
		}

		update_option( 'WPLANG', $locale );

		return '';
	}


	/**
	 * Store the time zone: a city (`America/Sao_Paulo`) or a manual offset (`UTC-3`), which WordPress
	 * keeps in a different option.
	 *
	 * @since 2.1.0
	 * @param string $zone The choice.
	 * @return string An error message, or '' when done.
	 */
	private static function save_timezone( $zone ) {
		if ( preg_match( '/^UTC[+-]/', $zone ) ) {
			update_option( 'gmt_offset', (float) preg_replace( '/UTC\+?/', '', $zone ) );
			update_option( 'timezone_string', '' );

			return '';
		}

		if ( ! in_array( $zone, timezone_identifiers_list( \DateTimeZone::ALL_WITH_BC ), true ) ) {
			return __( 'The time zone is not valid.', 'flexify-dashboard' );
		}

		update_option( 'timezone_string', $zone );

		return '';
	}


	/**
	 * A field of the schema.
	 *
	 * @since 2.1.0
	 * @param string $id Option name.
	 * @param string $type Field type.
	 * @param string $label Label.
	 * @param array  $extra Anything else: `description`, `options`, `value`, `visibility`…
	 * @return array
	 */
	public static function field( $id, $type, $label, array $extra = array() ) {
		// A checkbox over a two-word option is on when the option holds the first word.
		if ( isset( $extra['states'] ) && ! array_key_exists( 'value', $extra ) ) {
			$extra['value'] = get_option( $id ) === $extra['states'][0];
		}

		$field = array_merge(
			array(
				'id'          => $id,
				'label'       => $label,
				'type'        => $type,
				'description' => '',
				'value'       => self::from_stored( $type, get_option( $id ) ),
				'save'        => array(
					'adapter' => 'info' === $type ? 'none' : 'form_post',
					'name'    => $id,
				),
				'drawn'       => true,
			),
			$extra
		);

		return $field;
	}


	/**
	 * A stored value in the form the control of its type takes.
	 *
	 * @since 2.1.0
	 * @param string $type Field type.
	 * @param mixed  $value Stored value.
	 * @return mixed
	 */
	private static function from_stored( $type, $value ) {
		if ( 'checkbox' === $type ) {
			return ! empty( $value );
		}

		return false === $value || null === $value ? '' : ( is_scalar( $value ) ? (string) $value : $value );
	}


	/**
	 * Choices as the form takes them.
	 *
	 * @since 2.1.0
	 * @param array $choices Value => label.
	 * @return array[]
	 */
	public static function options( array $choices ) {
		$options = array();

		foreach ( $choices as $value => $label ) {
			$options[] = array(
				'value' => (string) $value,
				'label' => (string) $label,
			);
		}

		return $options;
	}


	/**
	 * A field fixed by a constant in wp-config.php: shown, not editable, with the reason.
	 *
	 * @since 2.1.0
	 * @param string $constant Constant name.
	 * @return array Extra field data, empty when the constant is not defined.
	 */
	private static function locked_by( $constant ) {
		if ( ! defined( $constant ) ) {
			return array();
		}

		return array(
			'disabled'    => true,
			/* translators: %s: name of a PHP constant */
			'description' => sprintf( __( 'Set by the %s constant in wp-config.php, so it cannot be changed here.', 'flexify-dashboard' ), $constant ),
		);
	}


	// phpcs:disable WordPress.WP.I18n.MissingArgDomain -- the labels below are core's own strings, translated by core.

	/**
	 * Settings → General.
	 *
	 * @since 2.1.0
	 * @return array[]
	 */
	private static function general_groups() {
		$site = array(
			self::field( 'blogname', 'text', __( 'Site Title' ) ),
			self::field(
				'blogdescription',
				'text',
				__( 'Tagline' ),
				array( 'description' => __( 'In a few words, explain what this site is about.' ) )
			),
			self::field(
				'site_icon',
				'image',
				__( 'Site Icon' ),
				array(
					'value'       => self::image_value( (int) get_option( 'site_icon' ) ),
					'description' => __( 'The icon browsers and apps show for the site. Square, at least 512 × 512 pixels.', 'flexify-dashboard' ),
				)
			),
		);

		$address = array();

		if ( ! is_multisite() ) {
			$warning = __( 'A wrong address makes the site and this panel unreachable. Save only if you are sure of the new one.', 'flexify-dashboard' );

			$address[] = self::field(
				'siteurl',
				'url',
				__( 'WordPress Address (URL)' ),
				array_merge( array( 'confirm' => $warning ), self::locked_by( 'WP_SITEURL' ) )
			);

			$address[] = self::field(
				'home',
				'url',
				__( 'Site Address (URL)' ),
				array_merge(
					array(
						'confirm'     => $warning,
						'description' => __( 'The address people type to reach the site, when it is not the folder WordPress is installed in.', 'flexify-dashboard' ),
					),
					self::locked_by( 'WP_HOME' )
				)
			);
		}

		$pending = (string) get_option( 'new_admin_email' );
		$current = (string) get_option( 'admin_email' );
		$waiting = '' !== $pending && $pending !== $current;

		$address[] = self::field(
			'new_admin_email',
			'email',
			__( 'Administration Email Address' ),
			array(
				'value'       => $waiting ? $pending : $current,
				'description' => $waiting
					/* translators: 1: current e-mail address, 2: new e-mail address */
					? sprintf( __( 'Still %1$s: a confirmation link was sent to %2$s. Type the current address again to cancel the change.', 'flexify-dashboard' ), $current, $pending )
					: __( 'This address is used for admin purposes. If you change this, an email will be sent to your new address to confirm it. The new address will not become active until confirmed.' ),
			)
		);

		$membership = array();

		if ( ! is_multisite() ) {
			// `get_editable_roles()` is an admin function, and this also runs for the REST route.
			require_once ABSPATH . 'wp-admin/includes/user.php';

			$membership[] = self::field( 'users_can_register', 'checkbox', __( 'Anyone can register' ) );
			$membership[] = self::field(
				'default_role',
				'select',
				__( 'New User Default Role' ),
				array( 'options' => self::options( array_map( 'translate_user_role', wp_list_pluck( get_editable_roles(), 'name' ) ) ) )
			);
		}

		$now = current_time( 'timestamp' ); // phpcs:ignore WordPress.DateTime.CurrentTimeTimestamp.Requested -- a local time is what the previews show.

		$locale = array(
			self::field(
				'WPLANG',
				'select',
				__( 'Site Language' ),
				array(
					'value'   => (string) get_option( 'WPLANG', '' ),
					'options' => self::options( self::languages() ),
				)
			),
			self::field(
				'timezone_string',
				'select',
				__( 'Timezone' ),
				array(
					'value'       => self::timezone_value(),
					'options'     => self::options( self::timezones() ),
					'description' => __( 'Choose either a city in the same timezone as you or a UTC (Coordinated Universal Time) time offset.' ),
				)
			),
			self::field(
				'date_format',
				'preset',
				__( 'Date Format' ),
				array( 'options' => self::format_presets( array( __( 'F j, Y' ), 'Y-m-d', 'm/d/Y', 'd/m/Y', 'd.m.Y' ), 'date_formats', $now ) )
			),
			self::field(
				'time_format',
				'preset',
				__( 'Time Format' ),
				array( 'options' => self::format_presets( array( __( 'g:i a' ), 'g:i A', 'H:i' ), 'time_formats', $now ) )
			),
			self::field(
				'start_of_week',
				'select',
				__( 'Week Starts On' ),
				array( 'options' => self::options( self::weekdays() ) )
			),
		);

		return array(
			array( 'id' => 'site', 'title' => __( 'Site identity', 'flexify-dashboard' ), 'description' => '', 'fields' => $site ),
			array( 'id' => 'address', 'title' => __( 'Address and contact', 'flexify-dashboard' ), 'description' => '', 'fields' => $address ),
			array( 'id' => 'membership', 'title' => __( 'Membership' ), 'description' => '', 'fields' => $membership ),
			array( 'id' => 'locale', 'title' => __( 'Language, date and time', 'flexify-dashboard' ), 'description' => '', 'fields' => $locale ),
		);
	}


	/**
	 * Settings → Writing.
	 *
	 * @since 2.1.0
	 * @return array[]
	 */
	private static function writing_groups() {
		$categories = wp_list_pluck( get_categories( array( 'hide_empty' => false ) ), 'name', 'term_id' );

		$defaults = array(
			self::field( 'default_category', 'select', __( 'Default Post Category' ), array( 'options' => self::options( $categories ) ) ),
		);

		if ( current_theme_supports( 'post-formats' ) ) {
			$formats = get_theme_support( 'post-formats' );
			$choices = array( '0' => get_post_format_string( 'standard' ) );

			foreach ( (array) ( $formats[0] ?? array() ) as $format ) {
				$choices[ $format ] = get_post_format_string( $format );
			}

			$defaults[] = self::field(
				'default_post_format',
				'select',
				__( 'Default Post Format' ),
				array(
					'value'   => (string) ( get_option( 'default_post_format' ) ?: '0' ),
					'options' => self::options( $choices ),
				)
			);
		}

		$mail = array();

		/** This filter is documented in wp-admin/options.php */
		if ( apply_filters( 'enable_post_by_email_configuration', true ) ) {
			$mail = array(
				self::field( 'mailserver_url', 'text', __( 'Mail Server' ) ),
				self::field( 'mailserver_port', 'integer', __( 'Port' ), array( 'customAttributes' => array( 'min' => 0, 'max' => 65535 ) ) ),
				self::field( 'mailserver_login', 'text', __( 'Login Name' ) ),
				self::field( 'mailserver_pass', 'password', __( 'Password' ) ),
				self::field( 'default_email_category', 'select', __( 'Default Mail Category' ), array( 'options' => self::options( $categories ) ) ),
			);
		}

		$services = array();

		/** This filter is documented in wp-admin/options.php */
		if ( apply_filters( 'enable_update_services_configuration', true ) ) {
			$services[] = '1' === (string) get_option( 'blog_public' )
				? self::field(
					'ping_sites',
					'textarea',
					__( 'Update Services' ),
					array( 'description' => __( 'When you publish a new post, WordPress automatically notifies the following site update services. Separate multiple service URLs with line breaks.', 'flexify-dashboard' ) )
				)
				: self::field(
					'ping_sites_off',
					'info',
					__( 'Update Services' ),
					array( 'description' => __( 'WordPress is not notifying any update services, because search engines are asked not to index this site (Settings → Reading).', 'flexify-dashboard' ) )
				);
		}

		return array(
			array( 'id' => 'defaults', 'title' => __( 'New posts', 'flexify-dashboard' ), 'description' => '', 'fields' => $defaults ),
			array(
				'id'          => 'mail',
				'title'       => __( 'Post via email' ),
				'description' => __( 'To post by e-mail, set up a secret e-mail account with POP3 access. Anything it receives is published, so keep the address to yourself.', 'flexify-dashboard' ),
				'fields'      => $mail,
			),
			array( 'id' => 'services', 'title' => __( 'Update Services' ), 'description' => '', 'fields' => $services ),
		);
	}


	/**
	 * Settings → Reading.
	 *
	 * @since 2.1.0
	 * @return array[]
	 */
	private static function reading_groups() {
		$front = array();
		$pages = wp_list_pluck( get_pages(), 'post_title', 'ID' );

		// Without a page there is nothing to choose: the latest posts are the home page.
		if ( $pages ) {
			$on_page = array( 'controller' => 'show_on_front', 'value' => 'page' );
			$choose = array( '0' => __( '&mdash; Select &mdash;' ) ) + $pages;

			$front = array(
				self::field(
					'show_on_front',
					'radio',
					__( 'Your homepage displays' ),
					array(
						'options' => self::options(
							array(
								'posts' => __( 'Your latest posts' ),
								'page'  => __( 'A static page (select below)', 'flexify-dashboard' ),
							)
						),
					)
				),
				self::field(
					'page_on_front',
					'select',
					__( 'Homepage', 'flexify-dashboard' ),
					array( 'options' => self::options( $choose ), 'visibility' => $on_page )
				),
				self::field(
					'page_for_posts',
					'select',
					__( 'Posts page', 'flexify-dashboard' ),
					array(
						'options'     => self::options( $choose ),
						'visibility'  => $on_page,
						'description' => __( 'Must be a different page from the homepage.', 'flexify-dashboard' ),
					)
				),
			);
		}

		$lists = array(
			self::field( 'posts_per_page', 'integer', __( 'Blog pages show at most' ), array( 'customAttributes' => array( 'min' => 1, 'step' => 1 ) ) ),
			self::field( 'posts_per_rss', 'integer', __( 'Syndication feeds show the most recent' ), array( 'customAttributes' => array( 'min' => 1, 'step' => 1 ) ) ),
			self::field(
				'rss_use_excerpt',
				'radio',
				__( 'For each post in a feed, include' ),
				array(
					'value'   => (string) (int) get_option( 'rss_use_excerpt' ),
					'options' => self::options(
						array(
							'0' => __( 'Full text' ),
							'1' => __( 'Excerpt' ),
						)
					),
				)
			),
		);

		$visibility = array(
			self::field(
				'blog_public',
				'checkbox',
				__( 'Discourage search engines from indexing this site' ),
				array(
					// The field asks the opposite of what the option stores.
					'value'       => '0' === (string) get_option( 'blog_public' ),
					'description' => __( 'It is up to search engines to honor this request.' ),
				)
			),
		);

		return array(
			array( 'id' => 'front', 'title' => __( 'Homepage', 'flexify-dashboard' ), 'description' => '', 'fields' => $front ),
			array( 'id' => 'lists', 'title' => __( 'Lists and feeds', 'flexify-dashboard' ), 'description' => '', 'fields' => $lists ),
			array( 'id' => 'visibility', 'title' => __( 'Search engine visibility' ), 'description' => '', 'fields' => $visibility ),
		);
	}

	// phpcs:enable WordPress.WP.I18n.MissingArgDomain


	/**
	 * An attachment as the image control takes it.
	 *
	 * @since 2.1.0
	 * @param int $attachment_id Attachment id.
	 * @return array { @type int $id @type string $url }
	 */
	private static function image_value( $attachment_id ) {
		$url = $attachment_id ? wp_get_attachment_image_url( $attachment_id, 'thumbnail' ) : '';

		return array(
			'id'  => $url ? $attachment_id : 0,
			'url' => $url ? $url : '',
		);
	}


	/**
	 * The languages the site can be put in: those installed, then those it can install.
	 *
	 * @since 2.1.0
	 * @return array<string, string> Locale => name ('' is English).
	 */
	private static function languages() {
		require_once ABSPATH . 'wp-admin/includes/translation-install.php';

		$installed = get_available_languages();
		$available = wp_get_available_translations();
		$languages = array( '' => 'English (United States)' );

		foreach ( $installed as $locale ) {
			$languages[ $locale ] = isset( $available[ $locale ] ) ? $available[ $locale ]['native_name'] : $locale;
		}

		if ( current_user_can( 'install_languages' ) && wp_can_install_language_pack() ) {
			foreach ( $available as $locale => $translation ) {
				if ( ! isset( $languages[ $locale ] ) ) {
					/* translators: %s: language name */
					$languages[ $locale ] = sprintf( __( '%s (will be installed)', 'flexify-dashboard' ), $translation['native_name'] );
				}
			}
		}

		return $languages;
	}


	/**
	 * The time zone on screen: the city, or the manual offset when there is none.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	private static function timezone_value() {
		$zone = (string) get_option( 'timezone_string' );

		if ( '' !== $zone ) {
			return $zone;
		}

		$offset = (float) get_option( 'gmt_offset' );

		return 'UTC' . ( $offset < 0 ? '' : '+' ) . $offset;
	}


	/**
	 * Every time zone: the cities, then the manual offsets core offers.
	 *
	 * @since 2.1.0
	 * @return array<string, string> Value => label.
	 */
	private static function timezones() {
		$zones = array( 'UTC' => 'UTC' );

		foreach ( timezone_identifiers_list() as $zone ) {
			$zones[ $zone ] = str_replace( array( '_', '/' ), array( ' ', ' / ' ), $zone );
		}

		// The same half and quarter hours `wp_timezone_choice()` lists.
		$offsets = array( -12, -11.5, -11, -10.5, -10, -9.5, -9, -8.5, -8, -7.5, -7, -6.5, -6, -5.5, -5, -4.5, -4, -3.5, -3, -2.5, -2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 5.75, 6, 6.5, 7, 7.5, 8, 8.5, 8.75, 9, 9.5, 10, 10.5, 11, 11.5, 12, 12.75, 13, 13.75, 14 );

		foreach ( $offsets as $offset ) {
			$sign = $offset < 0 ? '-' : '+';
			$hours = (int) floor( abs( $offset ) );
			$minutes = (int) round( ( abs( $offset ) - $hours ) * 60 );

			$zones[ 'UTC' . ( $offset < 0 ? '' : '+' ) . $offset ] = 'UTC' . $sign . $hours . ( $minutes ? ':' . str_pad( (string) $minutes, 2, '0', STR_PAD_LEFT ) : '' );
		}

		// A stored value outside the list (an old alias, an odd offset) must still be on screen.
		$current = self::timezone_value();

		if ( ! isset( $zones[ $current ] ) ) {
			$zones[ $current ] = $current;
		}

		return $zones;
	}


	/**
	 * Date or time formats to choose from, each shown as it prints right now.
	 *
	 * @since 2.1.0
	 * @param string[] $formats Default formats.
	 * @param string   $filter Core filter that lets plugins change the list.
	 * @param int      $now Timestamp of the preview.
	 * @return array[]
	 */
	private static function format_presets( array $formats, $filter, $now ) {
		$choices = array();

		/** This filter is documented in wp-admin/options-general.php */
		foreach ( array_unique( apply_filters( $filter, $formats ) ) as $format ) {
			$choices[ $format ] = date_i18n( $format, $now );
		}

		return self::options( $choices );
	}


	/**
	 * The days of the week, as core numbers them.
	 *
	 * @since 2.1.0
	 * @return array<int, string>
	 */
	private static function weekdays() {
		global $wp_locale;

		$days = array();

		for ( $day = 0; $day <= 6; $day++ ) {
			$days[ $day ] = $wp_locale->get_weekday( $day );
		}

		return $days;
	}
}
