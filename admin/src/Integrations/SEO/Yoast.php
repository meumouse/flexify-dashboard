<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\SEO;

use WPSEO_Capability_Utils;
use WPSEO_Meta;
use WPSEO_Options;
use WPSEO_Taxonomy_Meta;
use WPSEO_Utils;

use Yoast\WP\SEO\Integrations\Watchers\Indexable_Post_Watcher;
use Yoast\WP\SEO\Integrations\Watchers\Indexable_Term_Watcher;

use WP_Post;
use WP_Term;

defined('ABSPATH') || exit;

/**
 * Class Yoast
 *
 * The only place that calls Yoast SEO.
 *
 * Yoast keeps what belongs to a post in its meta, under `_yoast_wpseo_`, and what belongs to a term
 * in one option that holds every term of the site. Both go through Yoast's own accessors
 * (`WPSEO_Meta`, `WPSEO_Taxonomy_Meta`): they validate each key and drop a value that equals its
 * default, so an emptied field leaves nothing behind.
 *
 * What the front end prints comes from a copy of those values (the "indexable"), which Yoast
 * rebuilds when the post or the term itself is saved. The panel stores after that save, so the
 * copy is rebuilt here once the values are in.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\SEO
 * @author MeuMouse.com
 */
class Yoast extends Provider {

	/**
	 * Classes of Yoast this class calls, each with the methods it needs.
	 *
	 * @since 2.1.0
	 * @var array<string, string[]>
	 */
	const REQUIRED = array(
		'WPSEO_Meta' => array( 'get_value', 'set_value' ),
		'WPSEO_Taxonomy_Meta' => array( 'get_term_meta', 'set_values' ),
		'WPSEO_Options' => array( 'get' ),
		'WPSEO_Utils' => array( 'is_metabox_active' ),
		'WPSEO_Capability_Utils' => array( 'current_user_can' ),
	);

	/**
	 * Flags Yoast keeps together in `meta-robots-adv`, separated by commas. Following links or not
	 * has a key of its own.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const ADVANCED_FLAGS = array( 'noimageindex', 'noarchive', 'nosnippet' );

	/**
	 * `meta-robots-noindex` of a post, by what the form calls each value.
	 *
	 * @since 2.1.0
	 * @var array<string, string>
	 */
	const POST_INDEX = array( 'default' => '0', 'noindex' => '1', 'index' => '2' );


	/**
	 * {@inheritDoc}
	 */
	public function id() {
		return 'yoast';
	}


	/**
	 * {@inheritDoc}
	 */
	public function is_available() {
		foreach ( self::REQUIRED as $class => $methods ) {
			foreach ( $methods as $method ) {
				if ( ! method_exists( $class, $method ) ) {
					return false;
				}
			}
		}

		return function_exists( 'wpseo_replace_vars' );
	}


	/**
	 * {@inheritDoc}
	 */
	public function supports( $object, $type ) {
		return (bool) WPSEO_Utils::is_metabox_active( $type, 'term' === $object ? 'taxonomy' : 'post_type' );
	}


	/**
	 * {@inheritDoc}
	 */
	public function sections() {
		return array(
			// Who edits the object edits these: Yoast has no rule of its own for them.
			'general' => true,
			// The same condition as Yoast's own "Advanced" tab.
			'advanced' => WPSEO_Capability_Utils::current_user_can( 'wpseo_edit_advanced_metadata' ) || ! WPSEO_Options::get( 'disableadvanced_meta' ),
			'social' => (bool) WPSEO_Options::get( 'opengraph' ),
		);
	}


	/**
	 * {@inheritDoc}
	 */
	public function features( $object ) {
		return array(
			'focus_keyword' => (bool) WPSEO_Options::get( 'keyword_analysis_active' ),
			'cornerstone' => (bool) WPSEO_Options::get( 'enable_cornerstone_content' ),
			// Each directive is stored by itself: a post may follow its type on indexing and still
			// tell robots not to follow its links.
			'robots_inherit' => 'index',
			// A term has indexing only.
			'robots_flags' => 'post' === $object,
		);
	}


	/**
	 * {@inheritDoc}
	 */
	public function read( $object, $subject ) {
		$values = self::empty_values();

		if ( 'term' === $object ) {
			$meta = self::term_meta( $subject );
			$get = function ( $key ) use ( $meta ) {
				return (string) ( $meta[ 'wpseo_' . $key ] ?? '' );
			};
			$description = $get( 'desc' );
			$index = $get( 'noindex' );
			$values['robots']['index'] = in_array( $index, array( 'index', 'noindex' ), true ) ? $index : 'default';
		} else {
			$get = function ( $key ) use ( $subject ) {
				return $subject->ID ? (string) WPSEO_Meta::get_value( $key, $subject->ID ) : '';
			};
			$description = $get( 'metadesc' );
			$index = array_search( $get( 'meta-robots-noindex' ), self::POST_INDEX, true );
			$advanced = array_map( 'trim', explode( ',', $get( 'meta-robots-adv' ) ) );
			$values['robots']['index'] = $index ? $index : 'default';
			$values['robots']['nofollow'] = '1' === $get( 'meta-robots-nofollow' );

			foreach ( self::ADVANCED_FLAGS as $flag ) {
				$values['robots'][ $flag ] = in_array( $flag, $advanced, true );
			}
		}

		$values['title'] = $get( 'title' );
		$values['description'] = $description;
		$values['focus_keyword'] = $get( 'focuskw' );
		$values['cornerstone'] = '1' === $get( 'is_cornerstone' );
		$values['canonical'] = $get( 'canonical' );
		$values['social'] = array(
			'title' => $get( 'opengraph-title' ),
			'description' => $get( 'opengraph-description' ),
			'image' => $get( 'opengraph-image' ),
			'image_id' => absint( $get( 'opengraph-image-id' ) ),
		);

		return $values;
	}


	/**
	 * {@inheritDoc}
	 */
	public function write( $object, $subject, array $values ) {
		$meta = array();
		$plain = array( 'title' => 'title', 'description' => 'term' === $object ? 'desc' : 'metadesc', 'focus_keyword' => 'focuskw', 'canonical' => 'canonical' );

		foreach ( $plain as $key => $meta_key ) {
			if ( isset( $values[ $key ] ) ) {
				$meta[ $meta_key ] = (string) $values[ $key ];
			}
		}

		if ( isset( $values['cornerstone'] ) ) {
			$meta['is_cornerstone'] = $values['cornerstone'] ? '1' : '0';
		}

		foreach ( (array) ( $values['social'] ?? array() ) as $key => $value ) {
			// No picture has no id either: Yoast stores an empty string, not a zero.
			$meta[ 'opengraph-' . str_replace( '_', '-', $key ) ] = 'image_id' === $key ? ( $value ? (string) $value : '' ) : (string) $value;
		}

		if ( isset( $values['robots'] ) ) {
			$meta += 'term' === $object ? array( 'noindex' => (string) ( $values['robots']['index'] ?? 'default' ) ) : self::post_robots( $values['robots'] );
		}

		if ( ! $meta ) {
			return true;
		}

		if ( 'term' === $object ) {
			// The accessor replaces everything the term has by what it is given: a key left out goes
			// back to its default. What is stored goes along with what changes.
			$stored = self::term_meta( $subject );

			foreach ( $meta as $key => $value ) {
				$stored[ 'wpseo_' . $key ] = $value;
			}

			WPSEO_Taxonomy_Meta::set_values( $subject->term_id, $subject->taxonomy, $stored );
			self::rebuild( Indexable_Term_Watcher::class, $subject->term_id );

			return true;
		}

		foreach ( $meta as $key => $value ) {
			WPSEO_Meta::set_value( $key, $value, $subject->ID );
		}

		self::rebuild( Indexable_Post_Watcher::class, $subject->ID );

		return true;
	}


	/**
	 * The robots of the form as the three keys of a post hold them.
	 *
	 * @since 2.1.0
	 * @param array $robots `index` and one boolean per flag.
	 * @return array<string, string>
	 */
	private static function post_robots( array $robots ) {
		$advanced = array();

		foreach ( self::ADVANCED_FLAGS as $flag ) {
			if ( ! empty( $robots[ $flag ] ) ) {
				$advanced[] = $flag;
			}
		}

		return array(
			'meta-robots-noindex' => self::POST_INDEX[ $robots['index'] ?? 'default' ] ?? '0',
			'meta-robots-nofollow' => empty( $robots['nofollow'] ) ? '0' : '1',
			'meta-robots-adv' => implode( ',', $advanced ),
		);
	}


	/**
	 * Everything Yoast stores for a term, defaults included.
	 *
	 * @since 2.1.0
	 * @param WP_Term $term The term.
	 * @return array
	 */
	private static function term_meta( $term ) {
		// A term that does not exist yet has nothing stored, and the accessor would look it up.
		$meta = $term->term_id ? WPSEO_Taxonomy_Meta::get_term_meta( (int) $term->term_id, $term->taxonomy ) : array();

		return is_array( $meta ) ? $meta : array();
	}


	/**
	 * Rebuild the copy of an object's values the front end reads.
	 *
	 * Yoast does it when the object itself is saved, which here happened before the values were
	 * stored. A failure costs nothing but time: the copy is also rebuilt when the page is next asked for.
	 *
	 * @since 2.1.0
	 * @param string $watcher Class of Yoast that builds the copy of that kind of object.
	 * @param int    $id Id of the object.
	 */
	private static function rebuild( $watcher, $id ) {
		if ( ! function_exists( 'YoastSEO' ) || ! class_exists( $watcher ) ) {
			return;
		}

		try {
			$instance = YoastSEO()->classes->get( $watcher );

			if ( is_object( $instance ) && method_exists( $instance, 'build_indexable' ) ) {
				$instance->build_indexable( (int) $id );
			}
		} catch ( \Throwable $error ) {
			return;
		}
	}


	/**
	 * {@inheritDoc}
	 */
	public function templates( $object, $type ) {
		if ( 'term' === $object ) {
			$title = (string) WPSEO_Options::get( 'title-tax-' . $type, '' );

			return array(
				'title' => '' !== $title ? $title : '%%term_title%% %%page%% %%sep%% %%sitename%%',
				'description' => (string) WPSEO_Options::get( 'metadesc-tax-' . $type, '' ),
			);
		}

		$title = (string) WPSEO_Options::get( 'title-' . $type, '' );

		return array(
			'title' => '' !== $title ? $title : '%%title%% %%page%% %%sep%% %%sitename%%',
			'description' => (string) WPSEO_Options::get( 'metadesc-' . $type, '' ),
		);
	}


	/**
	 * {@inheritDoc}
	 */
	public function render( $text, $object, $subject ) {
		// The variables read the fields of what they are handed, so a draft of the form resolves
		// as it stands.
		return (string) wpseo_replace_vars( $text, $subject );
	}


	/**
	 * {@inheritDoc}
	 */
	public function scores( $object, $subject ) {
		$kinds = array(
			'seo' => array( 'keyword_analysis_active', 'linkdex', __( 'SEO score', 'flexify-dashboard' ) ),
			'readability' => array( 'content_analysis_active', 'content_score', __( 'Readability', 'flexify-dashboard' ) ),
		);
		$term = 'term' === $object ? self::term_meta( $subject ) : array();
		$scores = array();

		foreach ( $kinds as $id => list( $option, $key, $label ) ) {
			if ( ! WPSEO_Options::get( $option ) ) {
				continue;
			}

			$stored = 'term' === $object ? ( $term[ 'wpseo_' . $key ] ?? '' ) : WPSEO_Meta::get_value( $key, $subject->ID );
			$value = '' !== (string) $stored && (int) $stored > 0 ? (int) $stored : null;

			// The bands of `WPSEO_Rank`.
			$scores[] = array( 'id' => $id, 'label' => $label, 'value' => $value, 'band' => self::band( $value, 41, 71 ) );
		}

		return $scores;
	}


	/**
	 * {@inheritDoc}
	 */
	public function overview( array $types ) {
		$prefix = isset( WPSEO_Meta::$meta_prefix ) ? WPSEO_Meta::$meta_prefix : '_yoast_wpseo_';

		// The bands of `WPSEO_Rank`.
		return self::overview_from_meta( $types, $prefix . 'linkdex', $prefix . 'metadesc', 41, 71, (bool) WPSEO_Options::get( 'keyword_analysis_active' ) );
	}
}
