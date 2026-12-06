<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\SEO;

use AIOSEO\Plugin\Common\Models\Post as Model;
use AIOSEO\Plugin\Common\Services\PostSeoService;

use WP_Error;
use WP_Post;

defined('ABSPATH') || exit;

/**
 * Class AIOSEO
 *
 * The only place that calls All in One SEO.
 *
 * All in One SEO keeps what belongs to a post in a table of its own, `aioseo_posts`, one row per
 * post, read and stored through its model. The model takes a partial save since 4.9.8 — the release
 * that brought `PostSeoService`, which is how this class tells: before it, a key left out went back
 * to its default.
 *
 * The values of a term are a feature of the paid version, stored elsewhere: the free one has
 * nowhere to keep them, so terms are not supported here.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\SEO
 * @author MeuMouse.com
 */
class AIOSEO extends Provider {

	/**
	 * Services of `aioseo()` this class calls, each with the method it needs. A dot walks into a
	 * service of a service.
	 *
	 * @since 2.1.0
	 * @var array<string, string>
	 */
	const REQUIRED_SERVICES = array(
		'tags' => 'replaceTags',
		'access' => 'hasCapability',
		'postSettings' => 'canAddPostSettingsMetabox',
		'meta.title' => 'getPostTypeTitle',
		'meta.description' => 'getPostTypeDescription',
	);

	/**
	 * Methods of the model this class calls.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const REQUIRED_MODEL = array( 'getPost', 'savePost', 'getKeywordColumnsWithLegacyFallback' );

	/**
	 * Id a draft of the form answers by while the variables are resolved. No post has it.
	 *
	 * @since 2.1.0
	 * @var int
	 */
	const DRAFT_ID = 2147483000;


	/**
	 * {@inheritDoc}
	 */
	public function id() {
		return 'aioseo';
	}


	/**
	 * {@inheritDoc}
	 */
	public function is_available() {
		if ( ! function_exists( 'aioseo' ) || ! class_exists( Model::class ) || ! class_exists( PostSeoService::class ) ) {
			return false;
		}

		foreach ( self::REQUIRED_MODEL as $method ) {
			if ( ! method_exists( Model::class, $method ) ) {
				return false;
			}
		}

		foreach ( self::REQUIRED_SERVICES as $path => $method ) {
			$service = aioseo();

			foreach ( explode( '.', $path ) as $name ) {
				$service = is_object( $service ) && isset( $service->$name ) ? $service->$name : null;
			}

			if ( ! is_object( $service ) || ! method_exists( $service, $method ) ) {
				return false;
			}
		}

		return true;
	}


	/**
	 * {@inheritDoc}
	 */
	public function supports( $object, $type ) {
		return 'post' === $object && (bool) aioseo()->postSettings->canAddPostSettingsMetabox( $type );
	}


	/**
	 * {@inheritDoc}
	 */
	public function sections() {
		$access = aioseo()->access;

		return array(
			'general' => (bool) $access->hasCapability( 'aioseo_page_general_settings' ),
			'advanced' => (bool) $access->hasCapability( 'aioseo_page_advanced_settings' ),
			'social' => (bool) $access->hasCapability( 'aioseo_page_social_settings' ),
		);
	}


	/**
	 * {@inheritDoc}
	 */
	public function features( $object ) {
		return array(
			'focus_keyword' => true,
			'cornerstone' => true,
			// "Use default settings" is one switch over every directive.
			'robots_inherit' => 'all',
			'robots_flags' => true,
		);
	}


	/**
	 * {@inheritDoc}
	 */
	public function read( $object, $subject ) {
		$values = self::empty_values();

		if ( 'post' !== $object || ! $subject->ID ) {
			return $values;
		}

		$row = Model::getPost( $subject->ID );
		$keywords = Model::getKeywordColumnsWithLegacyFallback( $row );
		$own = ! $row->robots_default;

		$values['title'] = (string) $row->title;
		$values['description'] = (string) $row->description;
		$values['focus_keyword'] = is_string( $keywords['focus_keyword'] ?? null ) ? $keywords['focus_keyword'] : '';
		$values['cornerstone'] = (bool) $row->pillar_content;
		$values['canonical'] = (string) $row->canonical_url;
		$values['robots']['index'] = ! $own ? 'default' : ( $row->robots_noindex ? 'noindex' : 'index' );

		foreach ( self::ROBOTS_FLAGS as $flag ) {
			// The switches keep their last position under "use default", where they mean nothing.
			$values['robots'][ $flag ] = $own && (bool) $row->{ 'robots_' . $flag };
		}

		$values['social']['title'] = (string) $row->og_title;
		$values['social']['description'] = (string) $row->og_description;
		// A picture of its own is one of several sources the row can name.
		$values['social']['image'] = 'custom_image' === $row->og_image_type ? (string) $row->og_image_custom_url : '';

		return $values;
	}


	/**
	 * {@inheritDoc}
	 */
	public function write( $object, $subject, array $values ) {
		if ( 'post' !== $object ) {
			return new WP_Error( 'flexify_dashboard_seo_unsupported', __( 'All in One SEO does not store SEO values for this.', 'flexify-dashboard' ), array( 'status' => 400 ) );
		}

		$data = array();
		$plain = array( 'title' => 'title', 'description' => 'description', 'canonical' => 'canonicalUrl' );

		foreach ( $plain as $key => $field ) {
			if ( isset( $values[ $key ] ) ) {
				$data[ $field ] = (string) $values[ $key ];
			}
		}

		if ( isset( $values['cornerstone'] ) ) {
			$data['pillar_content'] = (bool) $values['cornerstone'];
		}

		if ( isset( $values['focus_keyword'] ) ) {
			$data += self::keyword_fields( $subject->ID, (string) $values['focus_keyword'] );
		}

		if ( isset( $values['robots'] ) ) {
			$index = $values['robots']['index'] ?? 'default';
			$data['default'] = 'default' === $index;
			$data['noindex'] = 'noindex' === $index;

			foreach ( self::ROBOTS_FLAGS as $flag ) {
				$data[ $flag ] = 'default' !== $index && ! empty( $values['robots'][ $flag ] );
			}
		}

		$social = (array) ( $values['social'] ?? array() );

		foreach ( array( 'title' => 'og_title', 'description' => 'og_description' ) as $key => $field ) {
			if ( isset( $social[ $key ] ) ) {
				$data[ $field ] = (string) $social[ $key ];
			}
		}

		if ( isset( $social['image'] ) ) {
			// No picture of its own goes back to the source the site's settings name.
			$data['og_image_type'] = '' !== $social['image'] ? 'custom_image' : 'default';
			$data['og_image_custom_url'] = (string) $social['image'];
		}

		if ( ! $data ) {
			return true;
		}

		$error = Model::savePost( $subject->ID, $data );

		if ( is_string( $error ) && '' !== $error ) {
			return new WP_Error( 'flexify_dashboard_seo_save_failed', __( 'All in One SEO could not store the values.', 'flexify-dashboard' ), array( 'status' => 500 ) );
		}

		return true;
	}


	/**
	 * The focus keyword in the two places the row keeps it.
	 *
	 * The column is what All in One SEO's editor reads; the older list of keyphrases is still what
	 * its analysis and some of its screens read, and it holds the additional ones too.
	 *
	 * @since 2.1.0
	 * @param int    $post_id Post.
	 * @param string $keyword Focus keyword.
	 * @return array
	 */
	private static function keyword_fields( $post_id, $keyword ) {
		$keyphrases = json_decode( (string) wp_json_encode( Model::getPost( $post_id )->keyphrases ), true );
		$keyphrases = is_string( $keyphrases ) ? json_decode( $keyphrases, true ) : $keyphrases;
		$keyphrases = is_array( $keyphrases ) ? $keyphrases : array();
		$keyphrases['focus'] = is_array( $keyphrases['focus'] ?? null ) ? $keyphrases['focus'] : array();
		$keyphrases['focus']['keyphrase'] = $keyword;

		return array( 'keyphrases' => $keyphrases, 'focus_keyword' => $keyword );
	}


	/**
	 * {@inheritDoc}
	 */
	public function templates( $object, $type ) {
		if ( 'post' !== $object ) {
			return array( 'title' => '', 'description' => '' );
		}

		return array(
			'title' => (string) aioseo()->meta->title->getPostTypeTitle( $type ),
			'description' => (string) aioseo()->meta->description->getPostTypeDescription( $type ),
		);
	}


	/**
	 * {@inheritDoc}
	 */
	public function render( $text, $object, $subject ) {
		if ( ! $subject instanceof WP_Post ) {
			return (string) $text;
		}

		// All in One SEO resolves its variables from an id, by reading the post again: it cannot be
		// handed a draft. The draft is left where WordPress looks first, under an id no post has, so
		// what is stored is never the one read — nor is it touched.
		$draft = clone $subject;
		$draft->ID = self::DRAFT_ID;
		$draft->filter = 'raw';

		$previous = $GLOBALS['post'] ?? null;
		wp_cache_set( self::DRAFT_ID, $draft, 'posts' );
		$GLOBALS['post'] = $draft; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited

		try {
			return (string) aioseo()->tags->replaceTags( $text, self::DRAFT_ID );
		} finally {
			wp_cache_delete( self::DRAFT_ID, 'posts' );
			$GLOBALS['post'] = $previous; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		}
	}


	/**
	 * {@inheritDoc}
	 */
	public function scores( $object, $subject ) {
		if ( 'post' !== $object || ! $subject->ID ) {
			return array();
		}

		$stored = (int) Model::getPost( $subject->ID )->seo_score;
		$value = $stored > 0 ? $stored : null;

		return array(
			array(
				'id' => 'seo',
				'label' => __( 'TruSEO score', 'flexify-dashboard' ),
				'value' => $value,
				// The bands of All in One SEO's own overview.
				'band' => self::band( $value, 50, 80 ),
			),
		);
	}


	/**
	 * {@inheritDoc}
	 */
	public function overview( array $types ) {
		global $wpdb;

		if ( ! $types ) {
			return self::overview_of( null, 50, 80, true );
		}

		$table = $wpdb->prefix . 'aioseo_posts';
		$in = implode( ', ', array_fill( 0, count( $types ), '%s' ) );

		// phpcs:disable WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare, WordPress.DB.DirectDatabaseQuery -- the table is All in One SEO's own and the placeholders of the list are built above; counted live for the dashboard.
		$row = $wpdb->get_row(
			$wpdb->prepare(
				"SELECT COUNT(*) AS total,
					SUM( seo.seo_score >= 80 ) AS good,
					SUM( seo.seo_score >= 50 AND seo.seo_score < 80 ) AS ok,
					SUM( seo.seo_score > 0 AND seo.seo_score < 50 ) AS bad,
					SUM( seo.description IS NULL OR seo.description = '' ) AS missing
				FROM {$wpdb->posts} AS p
				LEFT JOIN {$table} AS seo ON seo.post_id = p.ID
				WHERE p.post_status = 'publish' AND p.post_type IN ( {$in} )",
				array_values( $types )
			)
		);
		// phpcs:enable

		// The bands of All in One SEO's own overview.
		return self::overview_of( $row, 50, 80, true );
	}
}
