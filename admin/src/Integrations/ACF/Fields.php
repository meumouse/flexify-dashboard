<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\ACF;

defined('ABSPATH') || exit;

/**
 * Class Fields
 *
 * Turns an Advanced Custom Fields field into what the panel draws, and a value into what each side
 * expects.
 *
 * A field of ACF is an array with everything its own form needs: markup classes, the input name,
 * settings of the field builder. The panel draws the field with its own kit, so only what the
 * drawing needs travels: the key, the label, the type and the settings of that type.
 *
 * Values travel in a neutral shape, which is not always the one ACF stores: a date is `Y-m-d` here
 * and `Ymd` there, a switch is a boolean here and `1` or `0` there. `to_client()` and
 * `from_client()` are the two directions; the second answers what the native form would have
 * posted, so ACF's own `update_value` of each type receives what it was written for.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\ACF
 * @author MeuMouse.com
 */
class Fields {

	/**
	 * Field types the panel draws and writes. Any other type (of ACF PRO, or registered by another
	 * plugin) is listed with a way to the classic screen, and never written.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const DRAWN_TYPES = array(
		'text',
		'textarea',
		'number',
		'range',
		'email',
		'url',
		'password',
		'select',
		'checkbox',
		'radio',
		'button_group',
		'true_false',
		'date_picker',
		'date_time_picker',
		'time_picker',
		'color_picker',
		'message',
		'tab',
		'accordion',
		'group',
		'wysiwyg',
		'oembed',
		'link',
		'image',
		'file',
		'post_object',
		'page_link',
		'relationship',
		'taxonomy',
		'user',
	);

	/**
	 * Types that hold the id of something else (a file, a post, a term, a user). The form answers
	 * the label of what is stored beside the value (`Choices::refs()`).
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const REFERENCE_TYPES = array( 'image', 'file', 'post_object', 'page_link', 'relationship', 'taxonomy', 'user' );

	/**
	 * Types that only arrange the form: they hold no value.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const LAYOUT_TYPES = array( 'message', 'tab', 'accordion' );

	/**
	 * Settings of each type the drawing reads, besides the ones every field has.
	 *
	 * @since 2.1.0
	 * @var array<string, string[]>
	 */
	const SETTINGS = array(
		'text' => array( 'placeholder', 'prepend', 'append', 'maxlength' ),
		'textarea' => array( 'placeholder', 'maxlength', 'rows' ),
		'number' => array( 'placeholder', 'prepend', 'append', 'min', 'max', 'step' ),
		'range' => array( 'prepend', 'append', 'min', 'max', 'step' ),
		'email' => array( 'placeholder', 'prepend', 'append' ),
		'url' => array( 'placeholder' ),
		'password' => array( 'placeholder', 'prepend', 'append' ),
		'select' => array( 'allow_null', 'multiple', 'placeholder' ),
		'checkbox' => array( 'layout', 'toggle', 'allow_custom' ),
		'radio' => array( 'layout', 'allow_null', 'other_choice' ),
		'button_group' => array( 'layout', 'allow_null' ),
		'true_false' => array( 'message', 'ui_on_text', 'ui_off_text' ),
		'date_picker' => array( 'first_day' ),
		'date_time_picker' => array( 'first_day' ),
		'time_picker' => array(),
		'color_picker' => array( 'enable_opacity' ),
		'message' => array( 'new_lines' ),
		'tab' => array( 'placement', 'endpoint' ),
		'accordion' => array( 'open', 'multi_expand', 'endpoint' ),
		'group' => array( 'layout' ),
		'wysiwyg' => array(),
		'oembed' => array(),
		'link' => array(),
		'image' => array( 'mime_types' ),
		'file' => array( 'mime_types' ),
		'post_object' => array( 'allow_null' ),
		'page_link' => array( 'allow_null' ),
		'relationship' => array( 'min', 'max' ),
		'taxonomy' => array( 'allow_null', 'taxonomy' ),
		'user' => array( 'allow_null' ),
	);


	/**
	 * Whether the panel draws a type.
	 *
	 * @since 2.1.0
	 * @param string $type Field type.
	 * @return bool
	 */
	public static function is_drawn( $type ) {
		return in_array( $type, self::DRAWN_TYPES, true );
	}


	/**
	 * Describe a field for the panel.
	 *
	 * The field goes through `acf_prepare_field()` first, so what a site changes on
	 * `acf/prepare_field` (a field hidden for a role, choices filled in from elsewhere, a field made
	 * read-only) reaches the panel the way it reaches the native form.
	 *
	 * @since 2.1.0
	 * @param array $field Field as `acf_get_fields()` answers it.
	 * @return array|null Null when the site hid the field.
	 */
	public static function describe( array $field ) {
		$key = (string) ( $field['key'] ?? '' );
		$prepared = acf_prepare_field( $field );

		if ( ! is_array( $prepared ) || '' === $key ) {
			return null;
		}

		$type = (string) ( $prepared['type'] ?? 'text' );

		$described = array(
			'key' => $key,
			// `acf_prepare_field()` swaps the name for the input name; `_name` is the one of the meta.
			'name' => (string) ( $prepared['_name'] ?? $field['name'] ?? '' ),
			'label' => wp_strip_all_tags( (string) ( $prepared['label'] ?? '' ) ),
			'type' => $type,
			'drawn' => self::is_drawn( $type ),
			'instructions' => wp_kses_post( (string) ( $prepared['instructions'] ?? '' ) ),
			'required' => ! empty( $prepared['required'] ),
			'disabled' => ! empty( $prepared['readonly'] ) || ! empty( $prepared['disabled'] ),
			'width' => self::width_of( $prepared ),
			'conditional_logic' => self::conditional_logic_of( $prepared ),
			'default' => in_array( $type, self::LAYOUT_TYPES, true ) ? null : self::default_of( $prepared ),
		);

		foreach ( self::SETTINGS[ $type ] ?? array() as $setting ) {
			if ( isset( $prepared[ $setting ] ) && '' !== $prepared[ $setting ] ) {
				$described[ $setting ] = is_scalar( $prepared[ $setting ] ) ? $prepared[ $setting ] : null;
			}
		}

		if ( isset( $prepared['choices'] ) && is_array( $prepared['choices'] ) ) {
			$described['choices'] = self::choices_of( $prepared['choices'] );
		}

		if ( in_array( $type, self::REFERENCE_TYPES, true ) ) {
			$described['many'] = self::is_many( $prepared );
		}

		if ( 'message' === $type ) {
			$message = (string) ( $prepared['message'] ?? '' );
			$described['message'] = ! empty( $prepared['esc_html'] ) ? esc_html( $message ) : wp_kses_post( $message );
		}

		if ( 'group' === $type ) {
			$described['sub_fields'] = self::describe_all( (array) ( $field['sub_fields'] ?? array() ) );
			// A group is drawn only when everything inside it is: half a group saved is a group broken.
			$described['drawn'] = ! self::has_undrawn( $described['sub_fields'] );
		}

		return $described;
	}


	/**
	 * Describe a list of fields, leaving out the ones the site hid.
	 *
	 * @since 2.1.0
	 * @param array $fields Fields.
	 * @return array
	 */
	public static function describe_all( array $fields ) {
		$described = array();

		foreach ( $fields as $field ) {
			$one = is_array( $field ) ? self::describe( $field ) : null;

			if ( $one ) {
				$described[] = $one;
			}
		}

		return $described;
	}


	/**
	 * Whether a described list holds a field the panel does not draw.
	 *
	 * @since 2.1.0
	 * @param array $described Described fields.
	 * @return bool
	 */
	public static function has_undrawn( array $described ) {
		foreach ( $described as $field ) {
			if ( empty( $field['drawn'] ) ) {
				return true;
			}
		}

		return false;
	}


	/**
	 * Whether a field that points at something else holds a list of them.
	 *
	 * @since 2.1.0
	 * @param array $field Field.
	 * @return bool
	 */
	public static function is_many( array $field ) {
		switch ( $field['type'] ?? '' ) {
			case 'relationship':
				return true;

			case 'taxonomy':
				return in_array( $field['field_type'] ?? 'checkbox', array( 'checkbox', 'multi_select' ), true );

			case 'post_object':
			case 'page_link':
			case 'user':
				return ! empty( $field['multiple'] );
		}

		return false;
	}


	/**
	 * Width of the field in the form, as a percentage, or 0 for the whole row.
	 *
	 * @since 2.1.0
	 * @param array $field Field.
	 * @return int
	 */
	private static function width_of( array $field ) {
		$width = absint( $field['wrapper']['width'] ?? 0 );

		return $width > 0 && $width < 100 ? $width : 0;
	}


	/**
	 * The conditional logic of a field: a list of groups, any of which shows the field; a group is a
	 * list of rules that must all hold.
	 *
	 * @since 2.1.0
	 * @param array $field Field.
	 * @return array
	 */
	private static function conditional_logic_of( array $field ) {
		$groups = array();

		foreach ( (array) ( $field['conditional_logic'] ?? array() ) as $group ) {
			$rules = array();

			foreach ( (array) $group as $rule ) {
				if ( ! is_array( $rule ) || empty( $rule['field'] ) ) {
					continue;
				}

				$rules[] = array(
					'field' => (string) $rule['field'],
					'operator' => (string) ( $rule['operator'] ?? '==' ),
					'value' => isset( $rule['value'] ) ? (string) $rule['value'] : '',
				);
			}

			if ( $rules ) {
				$groups[] = $rules;
			}
		}

		return $groups;
	}


	/**
	 * Choices as a list, in the order they were written. A choice that is itself a list is a group
	 * of choices under a heading.
	 *
	 * @since 2.1.0
	 * @param array $choices Choices as `value => label`.
	 * @return array
	 */
	private static function choices_of( array $choices ) {
		$list = array();

		foreach ( $choices as $value => $label ) {
			if ( is_array( $label ) ) {
				foreach ( $label as $sub_value => $sub_label ) {
					$list[] = array( 'value' => (string) $sub_value, 'label' => wp_strip_all_tags( (string) $sub_label ), 'group' => (string) $value );
				}

				continue;
			}

			$list[] = array( 'value' => (string) $value, 'label' => wp_strip_all_tags( (string) $label ) );
		}

		return $list;
	}


	/**
	 * What a field holds before anything is stored, in the shape the panel edits.
	 *
	 * @since 2.1.0
	 * @param array $field Field.
	 * @return mixed
	 */
	public static function default_of( array $field ) {
		if ( 'group' !== ( $field['type'] ?? '' ) ) {
			return self::to_client( $field, $field['default_value'] ?? null );
		}

		$values = array();

		foreach ( (array) ( $field['sub_fields'] ?? array() ) as $sub_field ) {
			if ( ! empty( $sub_field['key'] ) && ! in_array( $sub_field['type'] ?? '', self::LAYOUT_TYPES, true ) ) {
				$values[ $sub_field['key'] ] = self::default_of( $sub_field );
			}
		}

		return (object) $values;
	}


	/**
	 * A stored value in the shape the panel edits.
	 *
	 * @since 2.1.0
	 * @param array $field Field.
	 * @param mixed $value Value as `acf_get_value()` answers it.
	 * @return mixed
	 */
	public static function to_client( array $field, $value ) {
		$type = (string) ( $field['type'] ?? 'text' );

		switch ( $type ) {
			case 'true_false':
				return ! empty( $value );

			case 'checkbox':
				return self::strings( $value );

			case 'select':
				return ! empty( $field['multiple'] ) ? self::strings( $value ) : self::text( is_array( $value ) ? reset( $value ) : $value );

			case 'date_picker':
				return self::date( $value, array( 'Ymd', 'Y-m-d' ), 'Y-m-d' );

			case 'date_time_picker':
				return self::date( $value, array( 'Y-m-d H:i:s', 'Y-m-d H:i' ), 'Y-m-d\TH:i' );

			case 'time_picker':
				return self::date( $value, array( 'H:i:s', 'H:i' ), 'H:i' );

			case 'group':
				$values = array();

				foreach ( (array) ( $field['sub_fields'] ?? array() ) as $sub_field ) {
					if ( ! empty( $sub_field['key'] ) && ! in_array( $sub_field['type'] ?? '', self::LAYOUT_TYPES, true ) ) {
						$values[ $sub_field['key'] ] = self::to_client( $sub_field, is_array( $value ) ? ( $value[ $sub_field['key'] ] ?? null ) : null );
					}
				}

				return (object) $values;

			case 'wysiwyg':
				return is_string( $value ) ? $value : '';

			case 'link':
				$value = is_array( $value ) ? $value : array();

				return (object) array(
					'title' => self::text( $value['title'] ?? '' ),
					'url' => self::text( $value['url'] ?? '' ),
					'target' => self::text( $value['target'] ?? '' ),
				);

			case 'image':
			case 'file':
				// A value stored by another return format may be the whole attachment.
				$value = is_array( $value ) ? ( $value['ID'] ?? $value['id'] ?? 0 ) : $value;

				return absint( $value ) ? (string) absint( $value ) : '';

			case 'post_object':
			case 'page_link':
			case 'relationship':
			case 'taxonomy':
			case 'user':
				$list = self::strings( $value );

				return self::is_many( $field ) ? $list : ( $list[0] ?? '' );

			default:
				return self::text( $value );
		}
	}


	/**
	 * A value of the panel in the shape ACF's own form posts.
	 *
	 * @since 2.1.0
	 * @param array $field Field.
	 * @param mixed $value Value as the panel sent it.
	 * @return mixed
	 */
	public static function from_client( array $field, $value ) {
		$type = (string) ( $field['type'] ?? 'text' );

		switch ( $type ) {
			case 'true_false':
				return rest_sanitize_boolean( $value ) ? 1 : 0;

			case 'checkbox':
				return self::strings( $value );

			case 'select':
				return ! empty( $field['multiple'] ) ? self::strings( $value ) : self::text( $value );

			case 'date_picker':
				return self::date( $value, array( 'Y-m-d' ), 'Ymd' );

			case 'date_time_picker':
				return self::date( $value, array( 'Y-m-d\TH:i', 'Y-m-d\TH:i:s', 'Y-m-d H:i:s' ), 'Y-m-d H:i:s' );

			case 'time_picker':
				return self::date( $value, array( 'H:i', 'H:i:s' ), 'H:i:s' );

			case 'group':
				$values = array();
				$value = is_object( $value ) ? (array) $value : $value;

				foreach ( (array) ( $field['sub_fields'] ?? array() ) as $sub_field ) {
					$key = $sub_field['key'] ?? '';

					// A sub field left out was hidden by its conditional logic: the native form
					// does not post it either, and what is stored stays.
					if ( $key && is_array( $value ) && array_key_exists( $key, $value ) && ! in_array( $sub_field['type'] ?? '', self::LAYOUT_TYPES, true ) ) {
						$values[ $key ] = self::from_client( $sub_field, $value[ $key ] );
					}
				}

				return $values;

			case 'wysiwyg':
				return is_string( $value ) ? $value : '';

			case 'link':
				$value = is_object( $value ) ? (array) $value : $value;
				$url = is_array( $value ) ? esc_url_raw( trim( self::text( $value['url'] ?? '' ) ) ) : '';

				// A link with no address is no link: ACF stores '' for it.
				if ( '' === $url ) {
					return '';
				}

				return array(
					'title' => sanitize_text_field( self::text( $value['title'] ?? '' ) ),
					'url' => $url,
					'target' => '_blank' === ( $value['target'] ?? '' ) ? '_blank' : '',
				);

			case 'image':
			case 'file':
				return absint( self::text( $value ) ) ? absint( self::text( $value ) ) : '';

			case 'post_object':
			case 'page_link':
			case 'relationship':
			case 'taxonomy':
			case 'user':
				$list = array();

				foreach ( self::strings( $value ) as $one ) {
					// Only a page link holds something that is no id: the address of an archive.
					if ( is_numeric( $one ) ) {
						$list[] = absint( $one );
					} elseif ( 'page_link' === $type ) {
						$list[] = esc_url_raw( $one );
					}
				}

				$list = array_values( array_filter( $list ) );

				// Nothing chosen is '', which is what the empty control of the native form posts.
				if ( ! $list ) {
					return '';
				}

				return self::is_many( $field ) ? $list : $list[0];

			default:
				return self::text( $value );
		}
	}


	/**
	 * A value as text. Anything that is not a scalar has no place in a text field.
	 *
	 * @since 2.1.0
	 * @param mixed $value Value.
	 * @return string
	 */
	private static function text( $value ) {
		if ( is_bool( $value ) ) {
			return $value ? '1' : '';
		}

		return is_scalar( $value ) ? (string) $value : '';
	}


	/**
	 * A value as a list of texts, without the empty ones.
	 *
	 * @since 2.1.0
	 * @param mixed $value Value.
	 * @return string[]
	 */
	private static function strings( $value ) {
		if ( ! is_array( $value ) ) {
			$value = '' === self::text( $value ) ? array() : array( $value );
		}

		return array_values( array_filter( array_map( array( self::class, 'text' ), $value ), 'strlen' ) );
	}


	/**
	 * Rewrite a date or a time from one of the accepted formats to another, or '' when it is none.
	 *
	 * @since 2.1.0
	 * @param mixed    $value Value.
	 * @param string[] $from Formats accepted, tried in order.
	 * @param string   $to Format of the answer.
	 * @return string
	 */
	private static function date( $value, array $from, $to ) {
		$value = trim( self::text( $value ) );

		if ( '' === $value ) {
			return '';
		}

		foreach ( $from as $format ) {
			$date = \DateTime::createFromFormat( '!' . $format, $value );
			$errors = \DateTime::getLastErrors();

			// PHP rolls an impossible day over to the next month, with a warning: that is not a date.
			if ( $date && ( ! $errors || ( 0 === $errors['warning_count'] && 0 === $errors['error_count'] ) ) ) {
				return $date->format( $to );
			}
		}

		return '';
	}
}
