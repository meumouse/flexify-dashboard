<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\ACF;

defined('ABSPATH') || exit;

/**
 * Class Columns
 *
 * A custom field as a column of the list of what it belongs to: posts of any type (products
 * included), users and terms.
 *
 * ACF has no such thing, so the choice is a setting this class adds to every field in ACF's own
 * builder, on the "Presentation" tab (`fd_list_column`). It is stored with the field, travels in
 * the group's JSON, and a group registered in PHP sets it the same way.
 *
 * The columns are registered on the hooks of the native lists (`manage_users_columns`,
 * `manage_{type}_posts_columns`, `manage_edit-{taxonomy}_columns`), and nothing else: the panel's
 * lists already draw whatever sits on those hooks (`Rest\ListExtensions`, `Rest\PostsTables`), and
 * the native list of a type the panel does not take over shows the same column.
 *
 * Which fields a list has is read from the location rules of the groups, without a row to match
 * them against: a group located by category has its column in the posts list. The cell is then
 * only filled for the rows the group is really located on.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\ACF
 * @author MeuMouse.com
 */
class Columns {

	/**
	 * Name of the field setting.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const SETTING = 'fd_list_column';

	/**
	 * Prefix of the column key, followed by the field key.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const PREFIX = 'acf-';

	/**
	 * Field types whose value reads well in a cell. A password is never one.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const TYPES = array(
		'text', 'textarea', 'number', 'range', 'email', 'url',
		'select', 'checkbox', 'radio', 'button_group', 'true_false',
		'date_picker', 'date_time_picker', 'time_picker', 'color_picker',
		'wysiwyg', 'link', 'image', 'file',
		'post_object', 'page_link', 'relationship', 'taxonomy', 'user',
	);

	/**
	 * Most items of a list of choices or references a cell names before saying how many are left.
	 *
	 * @since 2.1.0
	 * @var int
	 */
	const MOST_ITEMS = 3;

	/**
	 * Whether the list hooks were registered.
	 *
	 * @since 2.1.0
	 * @var bool
	 */
	private $registered = false;

	/**
	 * Column fields by list (`kind:type`), field key → field.
	 *
	 * @since 2.1.0
	 * @var array
	 */
	private $fields = array();

	/**
	 * Keys of the groups located on a row (`object:id`).
	 *
	 * @since 2.1.0
	 * @var array
	 */
	private $located = array();


	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'acf/render_field_presentation_settings', array( $this, 'render_setting' ) );

		// The lists are read in wp-admin (the native ones, and `Rest\ListExtensions`) and over REST
		// (`Rest\PostsTables`); every post type and taxonomy is registered by both of these.
		add_action( 'admin_init', array( $this, 'register' ) );
		add_action( 'rest_api_init', array( $this, 'register' ) );
	}


	/**
	 * The setting of a field in ACF's builder.
	 *
	 * @since 2.1.0
	 * @param array $field Field being edited.
	 * @return void
	 */
	public function render_setting( $field ) {
		if ( ! is_array( $field ) || ! in_array( $field['type'] ?? '', self::TYPES, true ) || ! function_exists( 'acf_render_field_setting' ) ) {
			return;
		}

		acf_render_field_setting(
			$field,
			array(
				'label' => __( 'Show as a column in lists', 'flexify-dashboard' ),
				'instructions' => __( 'Adds a column with this field to the list of posts, users or terms the field group belongs to. Fields inside a group field are not shown.', 'flexify-dashboard' ),
				'name' => self::SETTING,
				'type' => 'true_false',
				'ui' => 1,
			),
			true
		);
	}


	/**
	 * Hang the columns on the hooks of every list.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register() {
		if ( $this->registered || ! Adapter::is_available() ) {
			return;
		}

		$this->registered = true;

		add_filter( 'manage_users_columns', fn( $columns ) => $this->add( $columns, 'user', '' ), 20 );
		add_filter( 'manage_users_custom_column', fn( $output, $key, $id ) => $this->filled( $output, $key, 'user', '', $id ), 10, 3 );

		// The media library and ACF's own lists are not lists of things with field groups to show.
		foreach ( get_post_types( array( 'show_ui' => true ) ) as $type ) {
			if ( 'attachment' === $type || 0 === strpos( $type, 'acf-' ) ) {
				continue;
			}

			add_filter( "manage_{$type}_posts_columns", fn( $columns ) => $this->add( $columns, 'post', $type ), 20 );
			add_action(
				"manage_{$type}_posts_custom_column",
				function ( $key, $id ) use ( $type ) {
					// Built from escaped pieces by `cell()`.
					echo $this->filled( '', $key, 'post', $type, $id ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
				},
				10,
				2
			);
		}

		foreach ( get_taxonomies( array( 'show_ui' => true ) ) as $taxonomy ) {
			add_filter( "manage_edit-{$taxonomy}_columns", fn( $columns ) => $this->add( $columns, 'term', $taxonomy ), 20 ); // phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
			add_filter( "manage_{$taxonomy}_custom_column", fn( $output, $key, $id ) => $this->filled( $output, $key, 'term', $taxonomy, $id ), 10, 3 );
		}
	}


	/**
	 * Add the fields of a list to its columns, before the date where there is one.
	 *
	 * @since 2.1.0
	 * @param mixed  $columns Columns so far.
	 * @param string $kind `post`, `user` or `term`.
	 * @param string $type Post type or taxonomy.
	 * @return mixed
	 */
	private function add( $columns, $kind, $type ) {
		if ( ! is_array( $columns ) ) {
			return $columns;
		}

		$added = array();

		foreach ( $this->fields_of( $kind, $type ) as $key => $field ) {
			$added[ self::PREFIX . $key ] = esc_html( (string) ( $field['label'] ?? $field['name'] ?? $key ) );
		}

		if ( ! $added || ! isset( $columns['date'] ) ) {
			return array_merge( $columns, $added );
		}

		$date = $columns['date'];
		unset( $columns['date'] );

		return array_merge( $columns, $added, array( 'date' => $date ) );
	}


	/**
	 * A cell of one of the columns, or what was there for a column that is not ours.
	 *
	 * @since 2.1.0
	 * @param mixed  $output What the cell holds so far.
	 * @param string $column Column key.
	 * @param string $kind `post`, `user` or `term`.
	 * @param string $type Post type or taxonomy.
	 * @param int    $id Row id.
	 * @return mixed
	 */
	private function filled( $output, $column, $kind, $type, $id ) {
		if ( ! is_string( $column ) || 0 !== strpos( $column, self::PREFIX ) ) {
			return $output;
		}

		$field = $this->fields_of( $kind, $type )[ substr( $column, strlen( self::PREFIX ) ) ] ?? null;
		$id = absint( $id );

		if ( ! $field || ! $id ) {
			return $output;
		}

		$row = $kind . ':' . $id;

		if ( ! isset( $this->located[ $row ] ) ) {
			$this->located[ $row ] = Adapter::located_on( $kind, $id );
		}

		// The group may sit on this list and not on this row: another role, another category.
		if ( ! in_array( $field['_fd_group'], $this->located[ $row ], true ) ) {
			return '';
		}

		$acf_id = 'post' === $kind ? $id : $kind . '_' . $id;

		return self::cell( $field, acf_get_value( $acf_id, $field ) );
	}


	/**
	 * The fields marked as columns in the groups that belong to a list.
	 *
	 * @since 2.1.0
	 * @param string $kind `post`, `user` or `term`.
	 * @param string $type Post type or taxonomy.
	 * @return array Field key → field, with the key of its group in `_fd_group`.
	 */
	private function fields_of( $kind, $type ) {
		$list = $kind . ':' . $type;

		if ( isset( $this->fields[ $list ] ) ) {
			return $this->fields[ $list ];
		}

		$this->fields[ $list ] = array();

		foreach ( (array) acf_get_field_groups() as $group ) {
			if ( empty( $group['active'] ) || ! self::belongs( (array) ( $group['location'] ?? array() ), $kind, $type ) ) {
				continue;
			}

			foreach ( (array) acf_get_fields( $group ) as $field ) {
				if ( ! empty( $field[ self::SETTING ] ) && in_array( $field['type'] ?? '', self::TYPES, true ) ) {
					$this->fields[ $list ][ $field['key'] ] = $field + array( '_fd_group' => $group['key'] );
				}
			}
		}

		return $this->fields[ $list ];
	}


	/**
	 * Whether a group's location rules can match a row of a list.
	 *
	 * ACF matches rules against one object; a list has none yet. So this reads the rules for what
	 * they say about the kind of thing: one set of rules joined by "and" has to name the list and
	 * not rule it out. A rule that only a row can answer (a role, a category) counts as naming it.
	 *
	 * @since 2.1.0
	 * @param array  $location The group's rules: sets joined by "or", each a list of rules joined by "and".
	 * @param string $kind `post`, `user` or `term`.
	 * @param string $type Post type or taxonomy.
	 * @return bool
	 */
	private static function belongs( array $location, $kind, $type ) {
		foreach ( $location as $rules ) {
			$named = false;

			foreach ( (array) $rules as $rule ) {
				$answer = self::rule_names( (array) $rule, $kind, $type );

				if ( false === $answer ) {
					continue 2;
				}

				$named = $named || true === $answer;
			}

			if ( $named ) {
				return true;
			}
		}

		return false;
	}


	/**
	 * What one location rule says about a list.
	 *
	 * @since 2.1.0
	 * @param array  $rule `param`, `operator`, `value`.
	 * @param string $kind `post`, `user` or `term`.
	 * @param string $type Post type or taxonomy.
	 * @return bool|null True when it names the list, false when it rules it out, null when it says nothing.
	 */
	private static function rule_names( array $rule, $kind, $type ) {
		$param = (string) ( $rule['param'] ?? '' );
		$value = (string) ( $rule['value'] ?? '' );
		$is = '!=' !== ( $rule['operator'] ?? '==' );

		if ( 'user' === $kind ) {
			return in_array( $param, array( 'user_form', 'user_role' ), true ) ? true : null;
		}

		if ( 'term' === $kind ) {
			if ( 'taxonomy' !== $param ) {
				return null;
			}

			return 'all' === $value ? $is : ( $value === $type ) === $is;
		}

		// Which post types the rule is about; an empty list is any.
		switch ( $param ) {
			case 'post_type':
				return ( $value === $type ) === $is;

			case 'post_category':
			case 'post_format':
				$types = array( 'post' );
				break;

			case 'page_template':
			case 'page_type':
			case 'page_parent':
			case 'page':
				$types = array( 'page' );
				break;

			case 'post_taxonomy':
				$taxonomy = get_taxonomy( strtok( $value, ':' ) );
				$types = $taxonomy ? (array) $taxonomy->object_type : array();
				break;

			case 'post':
				$types = array( (string) get_post_type( absint( $value ) ) );
				break;

			case 'post_status':
				$types = array();
				break;

			default:
				return null;
		}

		// "Is not in this category" still speaks of posts.
		return ! $types || in_array( $type, $types, true );
	}


	/**
	 * How a value reads in a cell: text, a link or a small image, already escaped.
	 *
	 * @since 2.1.0
	 * @param array $field Field.
	 * @param mixed $value Stored value.
	 * @return string HTML, or '' for nothing stored.
	 */
	public static function cell( array $field, $value ) {
		$type = (string) ( $field['type'] ?? '' );
		$value = Fields::to_client( $field, $value );

		if ( 'true_false' === $type ) {
			return esc_html( $value ? __( 'Yes', 'flexify-dashboard' ) : __( 'No', 'flexify-dashboard' ) );
		}

		if ( null === $value || '' === $value || array() === $value ) {
			return '';
		}

		switch ( $type ) {
			case 'select':
			case 'checkbox':
			case 'radio':
			case 'button_group':
				$choices = (array) ( $field['choices'] ?? array() );

				return self::some( array_map( fn( $one ) => (string) ( $choices[ $one ] ?? $one ), array_filter( (array) $value, 'is_scalar' ) ) );

			case 'date_picker':
			case 'date_time_picker':
			case 'time_picker':
				$shown = function_exists( 'acf_format_date' ) && ! empty( $field['display_format'] ) ? acf_format_date( str_replace( 'T', ' ', (string) $value ), $field['display_format'] ) : (string) $value;

				return esc_html( (string) $shown );

			case 'color_picker':
				// A colour stored as an array (the RGBA return format) has no single code to print.
				if ( ! is_string( $value ) ) {
					return '';
				}

				return sprintf(
					'<span style="%s" aria-hidden="true"></span> <code>%s</code>',
					esc_attr( 'display:inline-block;width:12px;height:12px;border-radius:999px;vertical-align:middle;background-color:' . $value ),
					esc_html( $value )
				);

			case 'url':
				return sprintf( '<a href="%s" target="_blank" rel="noopener noreferrer">%s</a>', esc_url( (string) $value ), esc_html( (string) preg_replace( '#^https?://#', '', (string) $value ) ) );

			case 'link':
				$url = is_array( $value ) ? (string) ( $value['url'] ?? '' ) : '';

				if ( '' === $url ) {
					return '';
				}

				return sprintf( '<a href="%s" target="_blank" rel="noopener noreferrer">%s</a>', esc_url( $url ), esc_html( '' !== (string) ( $value['title'] ?? '' ) ? (string) $value['title'] : $url ) );

			case 'wysiwyg':
			case 'textarea':
				return esc_html( wp_trim_words( wp_strip_all_tags( (string) $value ), 12 ) );

			case 'image':
				$refs = Choices::refs( $field, $value );
				$ref = $refs[0] ?? array();

				if ( ! empty( $ref['image'] ) ) {
					return sprintf( '<img src="%s" alt="%s" width="40" height="40" />', esc_url( $ref['image'] ), esc_attr( (string) $ref['label'] ) );
				}

				return self::some( array_column( $refs, 'label' ) );
		}

		if ( in_array( $type, Fields::REFERENCE_TYPES, true ) ) {
			return self::some( array_column( Choices::refs( $field, $value ), 'label' ) );
		}

		return is_scalar( $value ) ? esc_html( (string) $value ) : '';
	}


	/**
	 * A few names in a row, and how many more there are.
	 *
	 * @since 2.1.0
	 * @param array $names Names.
	 * @return string
	 */
	private static function some( array $names ) {
		$names = array_values( array_filter( array_map( 'strval', $names ), 'strlen' ) );
		$text = implode( ', ', array_slice( $names, 0, self::MOST_ITEMS ) );
		$rest = count( $names ) - self::MOST_ITEMS;

		if ( $rest > 0 ) {
			/* translators: 1: a few names, separated by commas; 2: how many more there are */
			$text = sprintf( __( '%1$s and %2$d more', 'flexify-dashboard' ), $text, $rest );
		}

		return esc_html( $text );
	}
}
