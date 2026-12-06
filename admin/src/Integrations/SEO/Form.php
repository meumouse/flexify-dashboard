<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\SEO;

use WP_Error;
use WP_Post;
use WP_Term;

defined('ABSPATH') || exit;

/**
 * Class Form
 *
 * The SEO form of an object, whichever plugin stores it: what the routes of `Rest\SEO` answer.
 *
 * Everything that is the same for the three plugins lives here — finding the object, who may edit
 * it, which part of the form a user gets, what a value may hold — so a provider only reads, writes
 * and resolves variables.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\SEO
 * @author MeuMouse.com
 */
class Form {

	/**
	 * The values of each part of the form. A part the user may not edit is not stored, whatever the
	 * request sends.
	 *
	 * @since 2.1.0
	 * @var array<string, string[]>
	 */
	const SECTIONS = array(
		'general' => array( 'title', 'description', 'focus_keyword', 'cornerstone' ),
		'advanced' => array( 'canonical', 'robots' ),
		'social' => array( 'social' ),
	);


	/**
	 * Whether the current user may edit the object.
	 *
	 * @since 2.1.0
	 * @param string $object One of `Provider::OBJECTS`.
	 * @param int    $id Id of the object, or 0 for one being created.
	 * @param string $type Post type or taxonomy of an object being created.
	 * @return bool
	 */
	public static function can_edit( $object, $id, $type ) {
		if ( 'term' === $object ) {
			if ( $id ) {
				return current_user_can( 'edit_term', $id );
			}

			$taxonomy = get_taxonomy( $type );

			return $taxonomy && current_user_can( $taxonomy->cap->edit_terms );
		}

		if ( $id ) {
			return current_user_can( 'edit_post', $id );
		}

		$post_type = get_post_type_object( $type );

		return $post_type && current_user_can( $post_type->cap->edit_posts );
	}


	/**
	 * The form of an object.
	 *
	 * `plugin` is null on a site with no SEO plugin. `supported` is false when there is one and the
	 * panel cannot edit this object through it: the screen then names the plugin and sends to its
	 * own editor.
	 *
	 * @since 2.1.0
	 * @param string $object One of `Provider::OBJECTS`.
	 * @param int    $id Id of the object, or 0 for one being created.
	 * @param string $type Post type or taxonomy of an object being created.
	 * @return array|WP_Error
	 */
	public static function form( $object, $id, $type ) {
		$running = Providers::running();

		if ( ! $running ) {
			return array( 'plugin' => null );
		}

		$subject = self::subject( $object, $id, $type );

		if ( is_wp_error( $subject ) ) {
			return $subject;
		}

		$type = self::type_of( $object, $subject );
		$provider = Providers::active();
		$form = array(
			'plugin' => array( 'id' => $running[0], 'name' => Providers::name( $running[0] ) ),
			// The other SEO plugins running beside it: two of them print two sets of tags.
			'others' => array_map( array( Providers::class, 'name' ), array_slice( $running, 1 ) ),
			'object' => $object,
			'id' => (int) $id,
			'supported' => false,
		);

		if ( ! $provider || ! $provider->supports( $object, $type ) ) {
			return $form;
		}

		$values = $id ? array_replace_recursive( Provider::empty_values(), $provider->read( $object, $subject ) ) : Provider::empty_values();

		return array_merge(
			$form,
			array(
				'supported' => true,
				'sections' => $provider->sections(),
				'features' => $provider->features( $object ),
				'values' => $values,
				'templates' => $provider->templates( $object, $type ),
				'preview' => self::preview_of( $provider, $object, $subject, $values['title'], $values['description'] ),
				// What the preview was resolved against. A screen that already holds something else —
				// a name typed while this was on its way — knows to ask for another.
				'subject' => self::fields_of( $object, $subject ),
				'scores' => $id ? $provider->scores( $object, $subject ) : array(),
			)
		);
	}


	/**
	 * How the published content of the site stands with its SEO plugin, for the dashboard.
	 *
	 * @since 2.1.0
	 * @return array `plugin` is null on a site with no SEO plugin the panel talks to.
	 */
	public static function overview() {
		$running = Providers::running();
		$provider = Providers::active();

		if ( ! $running || ! $provider ) {
			return array( 'plugin' => null );
		}

		$types = array();

		foreach ( get_post_types( array( 'public' => true ) ) as $type ) {
			// A file has a page of its own on few sites, and no editor of the plugin on any.
			if ( 'attachment' !== $type && $provider->supports( 'post', $type ) ) {
				$types[] = $type;
			}
		}

		return array_merge(
			array(
				'plugin' => array( 'id' => $running[0], 'name' => Providers::name( $running[0] ) ),
				'post_types' => $types,
			),
			$provider->overview( $types )
		);
	}


	/**
	 * The fields of an object the plugins' variables read most, as a screen holds them.
	 *
	 * @since 2.1.0
	 * @param string           $object One of `Provider::OBJECTS`.
	 * @param WP_Post|WP_Term  $subject The object.
	 * @return array{title: string, excerpt: string}
	 */
	private static function fields_of( $object, $subject ) {
		if ( 'term' === $object ) {
			// A name is stored with its entities encoded; a form shows the text.
			return array( 'title' => wp_specialchars_decode( (string) $subject->name, ENT_QUOTES ), 'excerpt' => '' );
		}

		return array( 'title' => (string) $subject->post_title, 'excerpt' => (string) $subject->post_excerpt );
	}


	/**
	 * Store values of an object.
	 *
	 * @since 2.1.0
	 * @param string $object One of `Provider::OBJECTS`.
	 * @param int    $id Id of the object.
	 * @param array  $values Values by key, as the form holds them.
	 * @return true|WP_Error
	 */
	public static function save( $object, $id, array $values ) {
		$subject = $id ? self::subject( $object, $id, '' ) : new WP_Error( 'flexify_dashboard_seo_no_object', __( 'Save the item before its SEO fields.', 'flexify-dashboard' ), array( 'status' => 400 ) );

		if ( is_wp_error( $subject ) ) {
			return $subject;
		}

		$provider = Providers::active();

		if ( ! $provider || ! $provider->supports( $object, self::type_of( $object, $subject ) ) ) {
			return new WP_Error( 'flexify_dashboard_seo_unsupported', __( 'The SEO plugin does not edit this item from here.', 'flexify-dashboard' ), array( 'status' => 400 ) );
		}

		$allowed = array();

		foreach ( array_keys( array_filter( $provider->sections() ) ) as $section ) {
			$allowed = array_merge( $allowed, self::SECTIONS[ $section ] ?? array() );
		}

		$values = self::sanitize( array_intersect_key( $values, array_flip( $allowed ) ) );

		return $values ? $provider->write( $object, $subject, $values ) : true;
	}


	/**
	 * What a search engine would show for an object, with what the form holds in place of what is
	 * stored.
	 *
	 * @since 2.1.0
	 * @param string $object One of `Provider::OBJECTS`.
	 * @param int    $id Id of the object, or 0 for one being created.
	 * @param string $type Post type or taxonomy of an object being created.
	 * @param string $title SEO title as typed.
	 * @param string $description Description as typed.
	 * @param array  $draft The object's own fields as the screen holds them: `title`, `excerpt`,
	 *                      `content` and `slug`.
	 * @return array|WP_Error
	 */
	public static function preview( $object, $id, $type, $title, $description, array $draft = array() ) {
		$subject = self::subject( $object, $id, $type, $draft );

		if ( is_wp_error( $subject ) ) {
			return $subject;
		}

		$provider = Providers::active();

		if ( ! $provider || ! $provider->supports( $object, self::type_of( $object, $subject ) ) ) {
			return new WP_Error( 'flexify_dashboard_seo_unsupported', __( 'The SEO plugin does not edit this item from here.', 'flexify-dashboard' ), array( 'status' => 400 ) );
		}

		return self::preview_of( $provider, $object, $subject, self::text( $title ), self::text( $description ) );
	}


	/**
	 * The preview of an object, with its address.
	 *
	 * @since 2.1.0
	 * @param Provider         $provider Provider.
	 * @param string           $object One of `Provider::OBJECTS`.
	 * @param WP_Post|WP_Term  $subject The object, or a draft of it.
	 * @param string           $title SEO title as typed.
	 * @param string           $description Description as typed.
	 * @return array{title: string, description: string, url: string}
	 */
	private static function preview_of( Provider $provider, $object, $subject, $title, $description ) {
		// A plugin that echoes while resolving a variable would break the answer.
		ob_start();

		try {
			$preview = $provider->preview( $object, $subject, $title, $description );
		} finally {
			ob_end_clean();
		}

		return $preview + array( 'url' => self::url_of( $object, $subject ) );
	}


	/**
	 * The address a visitor reaches the object at, or the site's while it has none.
	 *
	 * @since 2.1.0
	 * @param string           $object One of `Provider::OBJECTS`.
	 * @param WP_Post|WP_Term  $subject The object.
	 * @return string
	 */
	private static function url_of( $object, $subject ) {
		if ( 'term' === $object ) {
			$link = $subject->term_id ? get_term_link( $subject ) : '';
		} else {
			$link = $subject->ID ? get_permalink( $subject->ID ) : '';
		}

		return is_string( $link ) && '' !== $link ? $link : home_url( '/' );
	}


	/**
	 * The object a request is about, with what the screen holds laid over what is stored.
	 *
	 * @since 2.1.0
	 * @param string $object One of `Provider::OBJECTS`.
	 * @param int    $id Id of the object, or 0 for one being created.
	 * @param string $type Post type or taxonomy of an object being created.
	 * @param array  $draft Fields of the object as the screen holds them.
	 * @return WP_Post|WP_Term|WP_Error
	 */
	private static function subject( $object, $id, $type, array $draft = array() ) {
		$missing = new WP_Error( 'flexify_dashboard_seo_not_found', __( 'This item was not found.', 'flexify-dashboard' ), array( 'status' => 404 ) );

		if ( 'term' === $object ) {
			$term = $id ? get_term( $id ) : ( taxonomy_exists( $type ) ? new WP_Term( (object) array( 'term_id' => 0, 'taxonomy' => $type, 'name' => '', 'slug' => '', 'description' => '', 'parent' => 0, 'count' => 0 ) ) : null );

			if ( ! $term instanceof WP_Term ) {
				return $missing;
			}

			$term = clone $term;

			foreach ( array( 'title' => 'name', 'content' => 'description', 'slug' => 'slug' ) as $from => $to ) {
				if ( isset( $draft[ $from ] ) ) {
					$term->$to = self::draft_text( $draft[ $from ], 'content' === $from );
				}
			}

			return $term;
		}

		$post = $id ? get_post( $id ) : ( post_type_exists( $type ) ? new WP_Post( (object) array( 'ID' => 0, 'post_type' => $type, 'post_status' => 'draft', 'post_author' => get_current_user_id(), 'post_date' => current_time( 'mysql' ), 'post_modified' => current_time( 'mysql' ) ) ) : null );

		if ( ! $post instanceof WP_Post ) {
			return $missing;
		}

		$post = clone $post;

		foreach ( array( 'title' => 'post_title', 'excerpt' => 'post_excerpt', 'content' => 'post_content', 'slug' => 'post_name' ) as $from => $to ) {
			if ( isset( $draft[ $from ] ) ) {
				$post->$to = self::draft_text( $draft[ $from ], 'content' === $from );
			}
		}

		return $post;
	}


	/**
	 * A field of a draft. It is only ever read back as text, so markup is kept only where the
	 * stored field has it too.
	 *
	 * @since 2.1.0
	 * @param mixed $value Value from the request.
	 * @param bool  $html Whether the field holds markup.
	 * @return string
	 */
	private static function draft_text( $value, $html ) {
		$value = is_scalar( $value ) ? (string) $value : '';

		return $html ? wp_kses_post( $value ) : self::text( $value );
	}


	/**
	 * Post type or taxonomy of an object.
	 *
	 * @since 2.1.0
	 * @param string           $object One of `Provider::OBJECTS`.
	 * @param WP_Post|WP_Term  $subject The object.
	 * @return string
	 */
	private static function type_of( $object, $subject ) {
		return 'term' === $object ? $subject->taxonomy : $subject->post_type;
	}


	/**
	 * Values as they may be stored. A key of the wrong shape is dropped, not guessed.
	 *
	 * @since 2.1.0
	 * @param array $values Values by key.
	 * @return array
	 */
	private static function sanitize( array $values ) {
		$clean = array();

		foreach ( array( 'title', 'description', 'focus_keyword' ) as $key ) {
			if ( isset( $values[ $key ] ) && is_scalar( $values[ $key ] ) ) {
				$clean[ $key ] = self::text( $values[ $key ] );
			}
		}

		if ( isset( $values['cornerstone'] ) ) {
			$clean['cornerstone'] = (bool) $values['cornerstone'];
		}

		if ( isset( $values['canonical'] ) && is_scalar( $values['canonical'] ) ) {
			$clean['canonical'] = esc_url_raw( trim( (string) $values['canonical'] ) );
		}

		if ( isset( $values['robots'] ) && is_array( $values['robots'] ) ) {
			$index = $values['robots']['index'] ?? 'default';
			$clean['robots'] = array( 'index' => in_array( $index, array( 'default', 'index', 'noindex' ), true ) ? $index : 'default' );

			foreach ( Provider::ROBOTS_FLAGS as $flag ) {
				$clean['robots'][ $flag ] = ! empty( $values['robots'][ $flag ] );
			}
		}

		if ( isset( $values['social'] ) && is_array( $values['social'] ) ) {
			$social = $values['social'];
			$clean['social'] = array(
				'title' => self::text( is_scalar( $social['title'] ?? '' ) ? $social['title'] ?? '' : '' ),
				'description' => self::text( is_scalar( $social['description'] ?? '' ) ? $social['description'] ?? '' : '' ),
				'image' => esc_url_raw( is_scalar( $social['image'] ?? '' ) ? (string) ( $social['image'] ?? '' ) : '' ),
				'image_id' => absint( is_scalar( $social['image_id'] ?? 0 ) ? $social['image_id'] ?? 0 : 0 ),
			);
		}

		return $clean;
	}


	/**
	 * A line of text with no markup. Not `sanitize_text_field()`: it strips `%da`, `%ca` and any
	 * other percent sign followed by two hexadecimal digits, which is how `%date%` and `%category%`
	 * begin.
	 *
	 * @since 2.1.0
	 * @param mixed $value Value.
	 * @return string
	 */
	private static function text( $value ) {
		return trim( (string) preg_replace( '/\s+/u', ' ', wp_strip_all_tags( (string) $value ) ) );
	}
}
