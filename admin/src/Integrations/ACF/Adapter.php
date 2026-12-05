<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\ACF;

use WP_Error;

defined('ABSPATH') || exit;

/**
 * Class Adapter
 *
 * The only place that calls Advanced Custom Fields.
 *
 * ACF draws its fields with PHP on the native screens (meta boxes, `show_user_profile`,
 * `{taxonomy}_edit_form`…) and saves them from `$_POST`. The panel's screens render none of that,
 * so this asks ACF the same questions its own forms ask — which field groups are for this object,
 * which fields they hold, what is stored — and answers them as data.
 *
 * Only the documented functions are called, and `is_available()` checks every one of them: when a
 * release takes one away the integration turns itself off and the screens fall back to the notice
 * that sends to the classic screen, instead of failing in the middle of a save.
 *
 * Saving goes through `acf_save_post()`, the function ACF's own front-end form uses: it runs
 * `acf/save_post`, each type's `update_value`, the reference meta (`_name`), bidirectional fields
 * and revisions, so nothing of that is known here.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\ACF
 * @author MeuMouse.com
 */
class Adapter {

	/**
	 * Objects whose fields the panel edits.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const OBJECTS = array( 'user', 'term', 'comment', 'attachment', 'post', 'nav_menu', 'nav_menu_item' );

	/**
	 * Functions of ACF this class calls.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const REQUIRED_FUNCTIONS = array(
		'acf_get_field_groups',
		'acf_get_fields',
		'acf_get_field',
		'acf_prepare_field',
		'acf_get_value',
		'acf_save_post',
		'acf_validate_save_post',
		'acf_get_validation_errors',
		'acf_reset_validation_errors',
	);


	/**
	 * Whether ACF is active and still has everything this class calls.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	public static function is_available() {
		if ( ! class_exists( 'ACF' ) ) {
			return false;
		}

		foreach ( self::REQUIRED_FUNCTIONS as $function ) {
			if ( ! function_exists( $function ) ) {
				return false;
			}
		}

		return true;
	}


	/**
	 * The form of an object: its field groups, their fields and what is stored.
	 *
	 * @since 2.1.0
	 * @param string $object One of `OBJECTS`.
	 * @param int    $id Id of the object, or 0 for one being created.
	 * @param array  $context What else decides the field groups: `taxonomy`, `post_type`, and the
	 *                        attributes of a draft the location rules look at.
	 * @return array|WP_Error
	 */
	public static function form( $object, $id, array $context = array() ) {
		$target = self::target( $object, $id, $context );

		if ( is_wp_error( $target ) ) {
			return $target;
		}

		$groups = array();
		$values = array();
		$undrawn = array();
		$refs = array();

		foreach ( self::located_groups( $target ) as $group ) {
			$fields = (array) acf_get_fields( $group );
			$described = Fields::describe_all( $fields );
			$visible = array_column( $described, null, 'key' );

			foreach ( $fields as $field ) {
				$key = $field['key'] ?? '';

				if ( ! isset( $visible[ $key ] ) || in_array( $field['type'], Fields::LAYOUT_TYPES, true ) ) {
					continue;
				}

				if ( ! $visible[ $key ]['drawn'] ) {
					$undrawn[] = array( 'key' => $key, 'label' => $visible[ $key ]['label'], 'type' => $field['type'] );
					continue;
				}

				// A new object has nothing stored, and asking ACF for the values of id 0 would
				// answer the ones of whatever the request is about.
				$values[ $key ] = $id ? Fields::to_client( $field, acf_get_value( $target['acf_id'], $field ) ) : $visible[ $key ]['default'];

				self::collect_refs( $field, $values[ $key ], $refs );
			}

			$groups[] = array(
				'key' => (string) $group['key'],
				'title' => wp_strip_all_tags( (string) ( $group['title'] ?? '' ) ),
				'description' => wp_strip_all_tags( (string) ( $group['description'] ?? '' ) ),
				'position' => (string) ( $group['position'] ?? 'normal' ),
				'style' => (string) ( $group['style'] ?? 'default' ),
				'label_placement' => (string) ( $group['label_placement'] ?? 'top' ),
				'instruction_placement' => (string) ( $group['instruction_placement'] ?? 'label' ),
				'hide_on_screen' => array_values( array_map( 'strval', (array) ( $group['hide_on_screen'] ?? array() ) ) ),
				'fields' => $described,
			);
		}

		return array(
			'object' => $object,
			'id' => (int) $id,
			'groups' => $groups,
			// An object, so an empty form does not answer `[]` where the screen reads a map.
			'values' => (object) $values,
			'undrawn' => $undrawn,
			// What the stored ids point at, by field key: the form shows a title, not a number.
			'refs' => (object) $refs,
		);
	}


	/**
	 * One page of what a field of the object can point at (posts, terms, users).
	 *
	 * @since 2.1.0
	 * @param string $object One of `OBJECTS`.
	 * @param int    $id Id of the object, or 0 for one being created.
	 * @param string $field_key Key of the field.
	 * @param string $search What was typed.
	 * @param int    $page Page, from 1.
	 * @param array  $context See `form()`.
	 * @return array|WP_Error `items` and `more`.
	 */
	public static function choices( $object, $id, $field_key, $search = '', $page = 1, array $context = array() ) {
		$target = self::target( $object, $id, $context );

		if ( is_wp_error( $target ) ) {
			return $target;
		}

		// Only a field the object's own form shows: the route is no way to list a site's posts or
		// users through a field of somewhere else.
		$field = self::located_field( $target, (string) $field_key );

		if ( ! $field || ! in_array( $field['type'], array( 'post_object', 'page_link', 'relationship', 'taxonomy', 'user' ), true ) ) {
			return new WP_Error( 'flexify_dashboard_acf_no_field', __( 'This field was not found.', 'flexify-dashboard' ), array( 'status' => 404 ) );
		}

		return Choices::search( $field, $target['acf_id'], (string) $search, (int) $page );
	}


	/**
	 * Add what a field's stored ids point at to the list, going into a group's sub fields.
	 *
	 * @since 2.1.0
	 * @param array $field Field.
	 * @param mixed $value Its value, in the shape the panel edits.
	 * @param array $refs List by field key, added to.
	 * @return void
	 */
	private static function collect_refs( array $field, $value, array &$refs ) {
		if ( 'group' === $field['type'] ) {
			$value = (array) $value;

			foreach ( (array) ( $field['sub_fields'] ?? array() ) as $sub_field ) {
				if ( ! empty( $sub_field['key'] ) ) {
					self::collect_refs( $sub_field, $value[ $sub_field['key'] ] ?? null, $refs );
				}
			}

			return;
		}

		if ( in_array( $field['type'], Fields::REFERENCE_TYPES, true ) ) {
			$found = Choices::refs( $field, $value );

			if ( $found ) {
				$refs[ $field['key'] ] = $found;
			}
		}
	}


	/**
	 * A field of the groups located at an object, by key, looking inside group fields too. Null
	 * when it is not there or the site hid it.
	 *
	 * @since 2.1.0
	 * @param array  $target Answer of `target()`.
	 * @param string $key Field key.
	 * @return array|null
	 */
	private static function located_field( array $target, $key ) {
		foreach ( self::located_groups( $target ) as $group ) {
			$found = self::find_field( (array) acf_get_fields( $group ), $key );

			if ( $found ) {
				return $found;
			}
		}

		return null;
	}


	/**
	 * Look for a field by key in a list and in the sub fields of its groups.
	 *
	 * @since 2.1.0
	 * @param array  $fields Fields.
	 * @param string $key Field key.
	 * @return array|null
	 */
	private static function find_field( array $fields, $key ) {
		foreach ( $fields as $field ) {
			if ( ! is_array( $field ) || ! acf_prepare_field( $field ) ) {
				continue;
			}

			if ( ( $field['key'] ?? '' ) === $key ) {
				return $field;
			}

			if ( 'group' === ( $field['type'] ?? '' ) ) {
				$found = self::find_field( (array) ( $field['sub_fields'] ?? array() ), $key );

				if ( $found ) {
					return $found;
				}
			}
		}

		return null;
	}


	/**
	 * Check values against their fields, the way ACF's own form does before it saves.
	 *
	 * @since 2.1.0
	 * @param string $object One of `OBJECTS`.
	 * @param int    $id Id of the object, or 0 for one being created.
	 * @param array  $values Values by field key, as the panel edits them.
	 * @param array  $context See `form()`.
	 * @return array|WP_Error Messages by field key; empty when everything is valid.
	 */
	public static function validate( $object, $id, array $values, array $context = array() ) {
		$target = self::target( $object, $id, $context );

		if ( is_wp_error( $target ) ) {
			return $target;
		}

		return self::run_validation( self::posted_values( $target, $values ) );
	}


	/**
	 * Check and store values of an object.
	 *
	 * @since 2.1.0
	 * @param string $object One of `OBJECTS`.
	 * @param int    $id Id of the object.
	 * @param array  $values Values by field key, as the panel edits them.
	 * @param array  $context See `form()`.
	 * @return true|array|WP_Error True when stored; messages by field key when a value is not valid.
	 */
	public static function save( $object, $id, array $values, array $context = array() ) {
		if ( ! $id ) {
			return new WP_Error( 'flexify_dashboard_acf_no_object', __( 'Save the item before its fields.', 'flexify-dashboard' ), array( 'status' => 400 ) );
		}

		$target = self::target( $object, $id, $context );

		if ( is_wp_error( $target ) ) {
			return $target;
		}

		$posted = self::posted_values( $target, $values );

		// `acf_save_post()` stores what it is given. ACF's own REST fields and front-end form cut
		// the markup down first for whoever may not post unfiltered HTML, and so does this.
		if ( function_exists( 'acf_allow_unfiltered_html' ) ? ! acf_allow_unfiltered_html() : ! current_user_can( 'unfiltered_html' ) ) {
			$posted = wp_kses_post_deep( $posted );
		}

		$errors = self::run_validation( $posted );

		if ( $errors ) {
			return $errors;
		}

		if ( $posted ) {
			// ACF reads the values as a request posts them, slashed by WordPress.
			acf_save_post( $target['acf_id'], wp_slash( $posted ) );
			unset( $_POST['acf'] );
		}

		return true;
	}


	/**
	 * Whether the current user may edit the fields of an object.
	 *
	 * The fields belong to the object, so the answer is the object's own capability: whoever may
	 * edit a user may edit that user's fields.
	 *
	 * @since 2.1.0
	 * @param string $object One of `OBJECTS`.
	 * @param int    $id Id of the object, or 0 for one being created.
	 * @param array  $context See `form()`.
	 * @return bool
	 */
	public static function can_edit( $object, $id, array $context = array() ) {
		switch ( $object ) {
			case 'user':
				return $id ? current_user_can( 'edit_user', $id ) : current_user_can( 'create_users' );

			case 'term':
				if ( $id ) {
					return current_user_can( 'edit_term', $id );
				}

				$taxonomy = get_taxonomy( $context['taxonomy'] ?? '' );

				return $taxonomy && current_user_can( $taxonomy->cap->edit_terms );

			case 'comment':
				return $id && current_user_can( 'edit_comment', $id );

			case 'attachment':
				return $id && current_user_can( 'edit_post', $id );

			case 'post':
				if ( $id ) {
					return current_user_can( 'edit_post', $id );
				}

				$type = get_post_type_object( $context['post_type'] ?? '' );

				return $type && current_user_can( $type->cap->create_posts );

			case 'nav_menu':
			case 'nav_menu_item':
				return current_user_can( 'edit_theme_options' );
		}

		return false;
	}


	/**
	 * How ACF names an object and what its location rules are matched against.
	 *
	 * The screen arguments are the ones each of ACF's own forms passes to
	 * `acf_get_field_groups()`.
	 *
	 * @since 2.1.0
	 * @param string $object One of `OBJECTS`.
	 * @param int    $id Id of the object, or 0 for one being created.
	 * @param array  $context See `form()`.
	 * @return array|WP_Error `acf_id` and `screen`.
	 */
	private static function target( $object, $id, array $context ) {
		$id = absint( $id );
		$missing = new WP_Error( 'flexify_dashboard_acf_not_found', __( 'The item was not found.', 'flexify-dashboard' ), array( 'status' => 404 ) );

		switch ( $object ) {
			case 'user':
				if ( $id && ! get_userdata( $id ) ) {
					return $missing;
				}

				return array(
					'acf_id' => 'user_' . $id,
					'screen' => array( 'user_id' => $id ? $id : 'new', 'user_form' => $id ? 'edit' : 'add' ),
				);

			case 'term':
				$term = $id ? get_term( $id ) : null;
				$taxonomy = $term instanceof \WP_Term ? $term->taxonomy : sanitize_key( $context['taxonomy'] ?? '' );

				if ( ( $id && ! $term instanceof \WP_Term ) || ! taxonomy_exists( $taxonomy ) ) {
					return $missing;
				}

				return array( 'acf_id' => 'term_' . $id, 'screen' => array( 'taxonomy' => $taxonomy ) );

			case 'comment':
				$comment = get_comment( $id );

				if ( ! $comment ) {
					return $missing;
				}

				return array( 'acf_id' => 'comment_' . $id, 'screen' => array( 'comment' => get_post_type( $comment->comment_post_ID ) ) );

			case 'attachment':
				if ( 'attachment' !== get_post_type( $id ) ) {
					return $missing;
				}

				return array( 'acf_id' => $id, 'screen' => array( 'attachment_id' => $id, 'attachment' => $id ) );

			case 'post':
				$post_type = $id ? get_post_type( $id ) : sanitize_key( $context['post_type'] ?? '' );

				if ( ! $post_type || ! post_type_exists( $post_type ) ) {
					return $missing;
				}

				return array( 'acf_id' => $id, 'screen' => array_merge( self::draft_screen( $context ), array( 'post_id' => $id, 'post_type' => $post_type ) ) );

			case 'nav_menu':
				if ( ! wp_get_nav_menu_object( $id ) ) {
					return $missing;
				}

				return array( 'acf_id' => 'term_' . $id, 'screen' => array( 'nav_menu' => $id ) );

			case 'nav_menu_item':
				$item = $id ? get_post( $id ) : null;

				if ( ! $item || 'nav_menu_item' !== $item->post_type ) {
					return $missing;
				}

				// The menu and the depth are the ones stored, not ones the request names. The menu
				// is not part of the screen: with it there, the groups of the menu itself would be
				// located at each of its items. ACF's own form hands it over apart (`nav_menu_id`).
				$menus = wp_get_object_terms( $id, 'nav_menu', array( 'fields' => 'ids' ) );
				$depth = 0;
				$seen = array( $id => true );
				$parent = (int) get_post_meta( $id, '_menu_item_menu_item_parent', true );

				while ( $parent && ! isset( $seen[ $parent ] ) ) {
					$seen[ $parent ] = true;
					++$depth;
					$parent = (int) get_post_meta( $parent, '_menu_item_menu_item_parent', true );
				}

				return array(
					'acf_id' => $id,
					'nav_menu_id' => is_array( $menus ) && $menus ? (int) $menus[0] : 0,
					'screen' => array(
						'nav_menu_item' => (string) get_post_meta( $id, '_menu_item_type', true ),
						'nav_menu_item_id' => $id,
						'nav_menu_item_depth' => $depth,
					),
				);
		}

		return new WP_Error( 'flexify_dashboard_acf_bad_object', __( 'This kind of item has no custom fields.', 'flexify-dashboard' ), array( 'status' => 400 ) );
	}


	/**
	 * Attributes of a post being edited that location rules look at and that may not be stored yet.
	 *
	 * The native editor asks ACF again each time one of them changes (`check_screen`); here the
	 * screen sends them along and asks the form again.
	 *
	 * @since 2.1.0
	 * @param array $context Context of the request.
	 * @return array
	 */
	private static function draft_screen( array $context ) {
		$screen = array();

		foreach ( array( 'page_template', 'post_status', 'post_format' ) as $name ) {
			if ( isset( $context[ $name ] ) && '' !== $context[ $name ] ) {
				$screen[ $name ] = sanitize_text_field( (string) $context[ $name ] );
			}
		}

		if ( isset( $context['page_parent'] ) ) {
			$screen['page_parent'] = absint( $context['page_parent'] );
		}

		if ( isset( $context['post_terms'] ) && is_array( $context['post_terms'] ) ) {
			$screen['post_terms'] = array();

			foreach ( $context['post_terms'] as $taxonomy => $terms ) {
				if ( taxonomy_exists( $taxonomy ) ) {
					$screen['post_terms'][ $taxonomy ] = array_values( array_filter( array_map( 'absint', (array) $terms ) ) );
				}
			}
		}

		return $screen;
	}


	/**
	 * The keys of the field groups located on a stored object.
	 *
	 * @since 2.1.0
	 * @param string $object One of `OBJECTS`.
	 * @param int    $id Id of the object.
	 * @return string[]
	 */
	public static function located_on( $object, $id ) {
		$target = self::is_available() ? self::target( $object, $id, array() ) : null;

		return is_array( $target ) ? array_values( array_filter( array_column( self::located_groups( $target ), 'key' ) ) ) : array();
	}


	/**
	 * The field groups whose location rules match an object.
	 *
	 * @since 2.1.0
	 * @param array $target Answer of `target()`.
	 * @return array
	 */
	private static function located_groups( array $target ) {
		// The location rules of a menu item read the menu from here.
		if ( isset( $target['nav_menu_id'] ) && function_exists( 'acf_set_data' ) ) {
			acf_set_data( 'nav_menu_id', $target['nav_menu_id'] );
		}

		$groups = acf_get_field_groups( $target['screen'] );

		return is_array( $groups ) ? $groups : array();
	}


	/**
	 * The values a save may write, in the shape ACF's form posts them.
	 *
	 * Only fields of the groups located at the object, drawn by the panel and not read-only: the
	 * same narrowing ACF applies to its own forms since 6.8.11, so a request cannot write a field
	 * the object's screen would not have shown.
	 *
	 * @since 2.1.0
	 * @param array $target Answer of `target()`.
	 * @param array $values Values by field key, as the panel sent them.
	 * @return array
	 */
	private static function posted_values( array $target, array $values ) {
		$posted = array();

		foreach ( self::located_groups( $target ) as $group ) {
			$fields = (array) acf_get_fields( $group );
			$described = array_column( Fields::describe_all( $fields ), null, 'key' );

			foreach ( $fields as $field ) {
				$key = $field['key'] ?? '';

				if ( ! array_key_exists( $key, $values ) || ! isset( $described[ $key ] ) || in_array( $field['type'], Fields::LAYOUT_TYPES, true ) ) {
					continue;
				}

				if ( ! $described[ $key ]['drawn'] || $described[ $key ]['disabled'] ) {
					continue;
				}

				$posted[ $key ] = Fields::from_client( $field, $values[ $key ] );
			}
		}

		return $posted;
	}


	/**
	 * Run ACF's validation over posted values.
	 *
	 * `acf_validate_save_post()` is what the native form calls: it checks each value against its
	 * field and then fires `acf/validate_save_post`, where sites hang rules of their own.
	 *
	 * @since 2.1.0
	 * @param array $posted Values in the shape ACF's form posts them.
	 * @return array Messages by field key.
	 */
	private static function run_validation( array $posted ) {
		if ( ! $posted ) {
			return array();
		}

		$before = $_POST['acf'] ?? null; // phpcs:ignore WordPress.Security.NonceVerification.Missing, WordPress.Security.ValidatedSanitizedInput -- restored below, never read here.
		$_POST['acf'] = wp_slash( $posted );

		acf_reset_validation_errors();
		acf_validate_save_post();

		$errors = array();

		foreach ( (array) acf_get_validation_errors() as $error ) {
			// The input is `acf[field_a]`, or `acf[field_a][field_b]` for a field inside a group:
			// the last key is the field the message is about.
			if ( is_array( $error ) && preg_match_all( '/\[([^\]]+)\]/', (string) ( $error['input'] ?? '' ), $matches ) ) {
				$errors[ end( $matches[1] ) ] = wp_strip_all_tags( (string) ( $error['message'] ?? '' ) );
			}
		}

		acf_reset_validation_errors();

		if ( null === $before ) {
			unset( $_POST['acf'] );
		} else {
			$_POST['acf'] = $before;
		}

		return $errors;
	}
}
