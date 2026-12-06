<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\SEO;

use RankMath\Helper;

use WP_Error;
use WP_Post;
use WP_REST_Request;

defined('ABSPATH') || exit;

/**
 * Class RankMath
 *
 * The only place that calls Rank Math.
 *
 * Rank Math keeps its values in the meta of the object, under `rank_math_`, registered nowhere:
 * `wp/v2` neither answers nor accepts them. Its own editors store through `rankmath/v1/updateMeta`,
 * and so does this class — the route sanitizes each key, runs `rank_math/pre_update_metadata` and
 * removes a key that is sent empty, so none of that is repeated here. The route is called inside
 * the request, with the user of the request: its own permission check still decides.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\SEO
 * @author MeuMouse.com
 */
class RankMath extends Provider {

	/**
	 * Methods of `RankMath\Helper` this class calls.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const REQUIRED_HELPERS = array( 'is_plugin_ready', 'is_post_type_accessible', 'get_allowed_taxonomies', 'has_cap', 'is_advanced_mode', 'is_score_enabled', 'get_settings', 'replace_vars' );

	/**
	 * Route Rank Math's own editors store through.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const UPDATE_ROUTE = '/rankmath/v1/updateMeta';

	/**
	 * Flags of `rank_math_robots` by the name the form gives them: the same words.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const FLAGS = array( 'nofollow', 'noarchive', 'nosnippet', 'noimageindex' );


	/**
	 * {@inheritDoc}
	 */
	public function id() {
		return 'rank-math';
	}


	/**
	 * {@inheritDoc}
	 */
	public function is_available() {
		if ( ! function_exists( 'rank_math' ) || ! class_exists( Helper::class ) ) {
			return false;
		}

		foreach ( self::REQUIRED_HELPERS as $method ) {
			if ( ! method_exists( Helper::class, $method ) ) {
				return false;
			}
		}

		// Not ready while the site's registration is invalid: the variables are never built then.
		return Helper::is_plugin_ready() && isset( rank_math()->variables ) && method_exists( rank_math()->variables, 'setup' );
	}


	/**
	 * {@inheritDoc}
	 */
	public function supports( $object, $type ) {
		return 'term' === $object ? in_array( $type, (array) Helper::get_allowed_taxonomies(), true ) : (bool) Helper::is_post_type_accessible( $type );
	}


	/**
	 * {@inheritDoc}
	 */
	public function sections() {
		return array(
			'general' => (bool) Helper::has_cap( 'onpage_general' ),
			// The same two conditions as Rank Math's own "Advanced" tab.
			'advanced' => Helper::has_cap( 'onpage_advanced' ) && Helper::is_advanced_mode(),
			'social' => (bool) Helper::has_cap( 'onpage_social' ),
		);
	}


	/**
	 * {@inheritDoc}
	 */
	public function features( $object ) {
		return array(
			'focus_keyword' => true,
			'cornerstone' => 'post' === $object,
			// No robots of its own is "follow the post type" for every directive at once.
			'robots_inherit' => 'all',
			'robots_flags' => true,
		);
	}


	/**
	 * {@inheritDoc}
	 */
	public function read( $object, $subject ) {
		$id = self::id_of( $object, $subject );
		$meta = function ( $key ) use ( $object, $id ) {
			return get_metadata( $object, $id, 'rank_math_' . $key, true );
		};
		// Nothing stored reads as an empty string, which is not a list with one empty directive.
		$robots = array_values( array_filter( (array) $meta( 'robots' ), function ( $directive ) {
			return is_string( $directive ) && '' !== $directive;
		} ) );
		$values = array(
			'title' => (string) $meta( 'title' ),
			'description' => (string) $meta( 'description' ),
			// A list separated by commas, the first being the main one.
			'focus_keyword' => (string) $meta( 'focus_keyword' ),
			'cornerstone' => 'on' === $meta( 'pillar_content' ),
			'canonical' => (string) $meta( 'canonical_url' ),
			'robots' => array( 'index' => ! $robots ? 'default' : ( in_array( 'noindex', $robots, true ) ? 'noindex' : 'index' ) ),
			'social' => array(
				'title' => (string) $meta( 'facebook_title' ),
				'description' => (string) $meta( 'facebook_description' ),
				'image' => (string) $meta( 'facebook_image' ),
				'image_id' => absint( $meta( 'facebook_image_id' ) ),
			),
		);

		foreach ( self::FLAGS as $flag ) {
			$values['robots'][ $flag ] = in_array( $flag, $robots, true );
		}

		return $values;
	}


	/**
	 * {@inheritDoc}
	 */
	public function write( $object, $subject, array $values ) {
		$meta = array();
		$plain = array(
			'title' => 'rank_math_title',
			'description' => 'rank_math_description',
			'focus_keyword' => 'rank_math_focus_keyword',
			'canonical' => 'rank_math_canonical_url',
		);

		foreach ( $plain as $key => $meta_key ) {
			if ( isset( $values[ $key ] ) ) {
				$meta[ $meta_key ] = $values[ $key ];
			}
		}

		if ( isset( $values['cornerstone'] ) ) {
			$meta['rank_math_pillar_content'] = $values['cornerstone'] ? 'on' : '';
		}

		if ( isset( $values['robots'] ) ) {
			$meta['rank_math_robots'] = self::robots_meta( $values['robots'] );
		}

		foreach ( (array) ( $values['social'] ?? array() ) as $key => $value ) {
			$meta[ 'rank_math_facebook_' . $key ] = $value;
		}

		if ( ! $meta ) {
			return true;
		}

		$request = new WP_REST_Request( 'POST', self::UPDATE_ROUTE );
		$request->set_param( 'objectType', $object );
		$request->set_param( 'objectID', self::id_of( $object, $subject ) );
		$request->set_param( 'meta', $meta );

		$response = rest_do_request( $request );

		if ( $response->is_error() ) {
			return $response->as_error();
		}

		return true;
	}


	/**
	 * The robots of the form as `rank_math_robots` holds them: a list of directives, or nothing
	 * while the object follows its post type.
	 *
	 * @since 2.1.0
	 * @param array $robots `index` and one boolean per flag.
	 * @return string[]|string
	 */
	private static function robots_meta( array $robots ) {
		if ( 'default' === ( $robots['index'] ?? 'default' ) ) {
			return '';
		}

		$list = array( $robots['index'] );

		foreach ( self::FLAGS as $flag ) {
			if ( ! empty( $robots[ $flag ] ) ) {
				$list[] = $flag;
			}
		}

		return $list;
	}


	/**
	 * {@inheritDoc}
	 */
	public function templates( $object, $type ) {
		if ( 'term' === $object ) {
			return array(
				'title' => (string) Helper::get_settings( "titles.tax_{$type}_title", '%term% %sep% %sitename%' ),
				'description' => (string) Helper::get_settings( "titles.tax_{$type}_description", '%term_description%' ),
			);
		}

		return array(
			'title' => (string) Helper::get_settings( "titles.pt_{$type}_title", '%title% %sep% %sitename%' ),
			'description' => (string) Helper::get_settings( "titles.pt_{$type}_description", '' ),
		);
	}


	/**
	 * {@inheritDoc}
	 */
	public function render( $text, $object, $subject ) {
		// Rank Math builds its variables on `admin_enqueue_scripts` or `wp`; a REST request has
		// neither. The call does nothing the second time.
		rank_math()->variables->setup();

		if ( ! $subject instanceof WP_Post ) {
			return (string) Helper::replace_vars( $text, $subject );
		}

		// Some variables (`%excerpt%`, `%date%`) read the global post instead of the one handed over.
		$previous = $GLOBALS['post'] ?? null;
		$GLOBALS['post'] = $subject; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		setup_postdata( $subject );

		try {
			return (string) Helper::replace_vars( $text, $subject );
		} finally {
			wp_reset_postdata();
			$GLOBALS['post'] = $previous; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		}
	}


	/**
	 * The excerpt comes before the template of the post type, as on Rank Math's own front end.
	 *
	 * @since 2.1.0
	 * @param string            $object One of `OBJECTS`.
	 * @param WP_Post|\WP_Term  $subject The object.
	 * @param string            $template Description template of its kind.
	 * @return string
	 */
	protected function fallback_description( $object, $subject, $template ) {
		if ( $subject instanceof WP_Post && '' !== trim( (string) $subject->post_excerpt ) ) {
			return self::excerpt_of( $object, $subject );
		}

		return parent::fallback_description( $object, $subject, $template );
	}


	/**
	 * {@inheritDoc}
	 */
	public function scores( $object, $subject ) {
		if ( 'post' !== $object || ! Helper::is_score_enabled() ) {
			return array();
		}

		// Rank Math shows no score for a post with no focus keyword, whatever is stored; and a post
		// its editor never analysed has none stored, which is not a score of zero.
		$stored = '' !== trim( (string) get_post_meta( $subject->ID, 'rank_math_focus_keyword', true ) ) ? (int) get_post_meta( $subject->ID, 'rank_math_seo_score', true ) : 0;
		$value = $stored > 0 ? $stored : null;

		return array(
			array(
				'id' => 'seo',
				'label' => __( 'SEO score', 'flexify-dashboard' ),
				'value' => $value,
				// The bands of Rank Math's own list column.
				'band' => self::band( $value, 51, 81 ),
			),
		);
	}


	/**
	 * {@inheritDoc}
	 */
	public function overview( array $types ) {
		return self::overview_from_meta( $types, 'rank_math_seo_score', 'rank_math_description', 51, 81, (bool) Helper::is_score_enabled() );
	}


	/**
	 * Id of an object.
	 *
	 * @since 2.1.0
	 * @param string            $object One of `OBJECTS`.
	 * @param WP_Post|\WP_Term  $subject The object.
	 * @return int
	 */
	private static function id_of( $object, $subject ) {
		return (int) ( 'term' === $object ? $subject->term_id : $subject->ID );
	}
}
