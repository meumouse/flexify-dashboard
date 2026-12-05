<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\ACF;

defined('ABSPATH') || exit;

/**
 * Class Choices
 *
 * What a field that points at something else can point at, and how what it already points at reads.
 *
 * A post object, relationship, page link, taxonomy or user field stores ids. The native form fills
 * its list from an AJAX action of each type, which narrows the query by the field's settings and
 * then hands it to the filters a site hangs on it (`acf/fields/post_object/query`…). The panel
 * asks the same questions through here, so a list a site narrowed is narrowed in the panel too:
 *
 * - `search()` answers one page of what can be chosen;
 * - `refs()` answers the label (and, for a file, the address and the thumbnail) of what is stored.
 *
 * Where a type has a public method that answers its AJAX query (`get_ajax_query()`), that method
 * is called. Page link and user have none that returns instead of printing, so their query is
 * rebuilt here from the same settings and filters.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\ACF
 * @author MeuMouse.com
 */
class Choices {

	/**
	 * How many choices a page holds: what ACF's own lists ask for.
	 *
	 * @since 2.1.0
	 * @var int
	 */
	const PER_PAGE = 20;


	/**
	 * One page of what a field can point at.
	 *
	 * @since 2.1.0
	 * @param array      $field Field.
	 * @param int|string $acf_id ACF's id of the object being edited.
	 * @param string     $search What was typed, or '' for the first choices.
	 * @param int        $page Page, from 1.
	 * @return array `items` (`value`, `label` and maybe `group`) and `more`.
	 */
	public static function search( array $field, $acf_id, $search, $page ) {
		$page = max( 1, (int) $page );
		$search = (string) $search;

		switch ( $field['type'] ?? '' ) {
			case 'page_link':
				return self::page_links( $field, $acf_id, $search, $page );

			case 'user':
				return self::users( $field, $acf_id, $search, $page );
		}

		$type = function_exists( 'acf_get_field_type' ) ? acf_get_field_type( $field['type'] ?? '' ) : null;

		if ( ! $type || ! is_callable( array( $type, 'get_ajax_query' ) ) ) {
			return array( 'items' => array(), 'more' => false );
		}

		$answer = $type->get_ajax_query(
			array(
				'post_id' => $acf_id,
				// ACF unslashes the search itself, as it comes from a request.
				's' => wp_slash( $search ),
				'field_key' => $field['key'],
				'paged' => $page,
			)
		);

		$items = array();

		foreach ( is_array( $answer ) ? (array) ( $answer['results'] ?? array() ) : array() as $result ) {
			if ( isset( $result['children'] ) && is_array( $result['children'] ) ) {
				foreach ( $result['children'] as $child ) {
					$items[] = self::item( $child['id'] ?? '', $child['text'] ?? '', $result['text'] ?? '' );
				}

				continue;
			}

			$items[] = self::item( $result['id'] ?? '', $result['text'] ?? '' );
		}

		return array(
			'items' => $items,
			'more' => ! empty( $answer['more'] ) || count( $items ) >= (int) ( $answer['limit'] ?? self::PER_PAGE ),
		);
	}


	/**
	 * The labels of what a field holds.
	 *
	 * @since 2.1.0
	 * @param array $field Field.
	 * @param mixed $value Value in the shape the panel edits: an id as text, or a list of them.
	 * @return array List of `value`, `label` and, by type, `meta`, `image` and `url`.
	 */
	public static function refs( array $field, $value ) {
		$refs = array();

		foreach ( is_array( $value ) ? $value : array( $value ) as $one ) {
			$one = is_scalar( $one ) ? (string) $one : '';

			if ( '' !== $one ) {
				$refs[] = self::ref( $field, $one );
			}
		}

		return $refs;
	}


	/**
	 * The label of one stored value.
	 *
	 * @since 2.1.0
	 * @param array  $field Field.
	 * @param string $value Stored value.
	 * @return array
	 */
	private static function ref( array $field, $value ) {
		$id = absint( $value );
		/* translators: %s: id of an item that no longer exists */
		$ref = array( 'value' => $value, 'label' => sprintf( __( '#%s (not found)', 'flexify-dashboard' ), $value ) );

		switch ( $field['type'] ?? '' ) {
			case 'taxonomy':
				$term = get_term( $id );

				if ( $term instanceof \WP_Term ) {
					$ref['label'] = html_entity_decode( $term->name, ENT_QUOTES, 'UTF-8' );
				}

				return $ref;

			case 'user':
				$user = get_userdata( $id );

				if ( $user ) {
					$ref['label'] = $user->display_name;
					$ref['meta'] = $user->user_login;
				}

				return $ref;

			case 'image':
			case 'file':
				if ( 'attachment' !== get_post_type( $id ) ) {
					return $ref;
				}

				$url = (string) wp_get_attachment_url( $id );

				$ref['label'] = self::title_of( $id );
				$ref['meta'] = wp_basename( $url );
				$ref['url'] = $url;
				$ref['image'] = wp_attachment_is_image( $id ) ? (string) wp_get_attachment_image_url( $id, 'medium' ) : '';

				return $ref;
		}

		// A page link also stores the address of an archive, which is no post.
		if ( ! is_numeric( $value ) ) {
			$ref['label'] = $value;

			return $ref;
		}

		$post_type = get_post_type_object( (string) get_post_type( $id ) );

		if ( $post_type ) {
			$ref['label'] = self::title_of( $id );
			$ref['meta'] = $post_type->labels->singular_name;
		}

		return $ref;
	}


	/**
	 * Posts and archives a page link field can point at.
	 *
	 * The same query as the type's AJAX action, which prints its answer and ends the request.
	 *
	 * @since 2.1.0
	 * @param array      $field Field.
	 * @param int|string $acf_id ACF's id of the object being edited.
	 * @param string     $search What was typed.
	 * @param int        $page Page.
	 * @return array
	 */
	private static function page_links( array $field, $acf_id, $search, $page ) {
		$post_types = ! empty( $field['post_type'] ) ? (array) $field['post_type'] : array_keys( get_post_types( array( 'public' => true ) ) );

		$args = array(
			'posts_per_page' => self::PER_PAGE,
			'paged' => $page,
			'post_type' => $post_types,
			'perm' => 'readable',
			'acf_field_post_types' => (array) ( $field['post_type'] ?? array() ),
		);

		if ( '' !== $search ) {
			$args['s'] = $search;
		}

		if ( ! empty( $field['post_status'] ) ) {
			$args['post_status'] = (array) $field['post_status'];
		}

		if ( ! empty( $field['taxonomy'] ) && function_exists( 'acf_decode_taxonomy_terms' ) ) {
			$args['tax_query'] = array(); // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_tax_query -- the field's own setting.

			foreach ( (array) acf_decode_taxonomy_terms( $field['taxonomy'] ) as $taxonomy => $terms ) {
				$args['tax_query'][] = array( 'taxonomy' => $taxonomy, 'field' => 'slug', 'terms' => $terms );
			}
		}

		$args = self::readable( $args );
		$args = apply_filters( 'acf/fields/page_link/query', $args, $field, $acf_id );
		$args = apply_filters( 'acf/fields/page_link/query/name=' . $field['name'], $args, $field, $acf_id );
		$args = apply_filters( 'acf/fields/page_link/query/key=' . $field['key'], $args, $field, $acf_id );
		$args = self::readable( $args );

		$items = array();

		if ( ! empty( $field['allow_archives'] ) && 1 === $page ) {
			$links = array( home_url() );

			foreach ( (array) $args['post_type'] as $post_type ) {
				$links[] = get_post_type_archive_link( $post_type );
			}

			foreach ( array_unique( array_filter( $links ) ) as $link ) {
				if ( '' === $search || false !== stripos( $link, $search ) ) {
					$items[] = self::item( $link, $link, __( 'Archives', 'flexify-dashboard' ) );
				}
			}
		}

		$query = new \WP_Query( array_merge( $args, array( 'ignore_sticky_posts' => true, 'no_found_rows' => false ) ) );

		foreach ( $query->posts as $post ) {
			if ( ! current_user_can( 'read_post', $post->ID ) ) {
				continue;
			}

			$type = get_post_type_object( $post->post_type );
			$items[] = self::item( $post->ID, self::title_of( $post->ID ), $type ? $type->labels->name : '' );
		}

		return array( 'items' => $items, 'more' => $page < (int) $query->max_num_pages );
	}


	/**
	 * Users a user field can point at: the field's roles, then the site's filter.
	 *
	 * @since 2.1.0
	 * @param array      $field Field.
	 * @param int|string $acf_id ACF's id of the object being edited.
	 * @param string     $search What was typed.
	 * @param int        $page Page.
	 * @return array
	 */
	private static function users( array $field, $acf_id, $search, $page ) {
		$args = array(
			'number' => self::PER_PAGE,
			'paged' => $page,
			'orderby' => 'display_name',
			'count_total' => true,
		);

		if ( '' !== $search ) {
			$args['search'] = '*' . $search . '*';
		}

		if ( ! empty( $field['role'] ) ) {
			$args['role__in'] = (array) $field['role'];
		}

		$args = apply_filters( 'acf/fields/user/query', $args, $field, $acf_id );
		$query = new \WP_User_Query( $args );
		$type = function_exists( 'acf_get_field_type' ) ? acf_get_field_type( 'user' ) : null;
		$items = array();

		foreach ( (array) $query->get_results() as $user ) {
			if ( ! $user instanceof \WP_User ) {
				continue;
			}

			// The type's own label goes through `acf/fields/user/result`.
			$label = $type && is_callable( array( $type, 'get_result' ) ) ? $type->get_result( $user, $field, $acf_id ) : $user->display_name;
			$items[] = self::item( $user->ID, $label );
		}

		return array( 'items' => $items, 'more' => $page * self::PER_PAGE < (int) $query->get_total() );
	}


	/**
	 * Keep a query to what the current user may read, where this ACF knows how.
	 *
	 * @since 2.1.0
	 * @param array $args Query arguments.
	 * @return array
	 */
	private static function readable( array $args ) {
		return function_exists( 'acf_ensure_perm_readable_post_status' ) ? (array) acf_ensure_perm_readable_post_status( $args ) : $args;
	}


	/**
	 * One choice. ACF answers labels as markup for its own list (entities, a thumbnail before the
	 * title): the panel draws text.
	 *
	 * @since 2.1.0
	 * @param int|string $value Value.
	 * @param string     $label Label.
	 * @param string     $group Heading the choice sits under.
	 * @return array
	 */
	private static function item( $value, $label, $group = '' ) {
		$item = array(
			'value' => (string) $value,
			'label' => trim( html_entity_decode( wp_strip_all_tags( (string) $label ), ENT_QUOTES, 'UTF-8' ) ),
		);

		if ( '' !== (string) $group ) {
			$item['group'] = trim( html_entity_decode( wp_strip_all_tags( (string) $group ), ENT_QUOTES, 'UTF-8' ) );
		}

		return $item;
	}


	/**
	 * Title of a post, or what stands for it when it has none.
	 *
	 * @since 2.1.0
	 * @param int $post_id Post id.
	 * @return string
	 */
	private static function title_of( $post_id ) {
		$title = html_entity_decode( wp_strip_all_tags( get_the_title( $post_id ) ), ENT_QUOTES, 'UTF-8' );

		return '' !== $title ? $title : __( '(no title)', 'flexify-dashboard' );
	}
}
