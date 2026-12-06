<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\SEO;

use WP_Error;
use WP_Post;
use WP_Term;

defined('ABSPATH') || exit;

/**
 * Class Provider
 *
 * What the panel asks of an SEO plugin, whichever it is.
 *
 * Rank Math, Yoast SEO and All in One SEO keep the same things — a title, a description, a focus
 * keyword, what robots may do, what a shared link shows — each in a place and a shape of its own:
 * post meta under three prefixes, an option, a table. A subclass is the only place that knows one
 * of them, and it answers in the shape below, so the form, the routes and the screens are written
 * once.
 *
 * The values of an object:
 *
 *     title          string  As typed, variables of the plugin included (`%title%`, `%%title%%`,
 *                            `#post_title`). Empty follows the template of the post type.
 *     description    string  Same.
 *     focus_keyword  string
 *     cornerstone    bool    "Pillar content" for Rank Math and All in One SEO.
 *     canonical      string  Empty is the object's own address.
 *     robots         array   `index`: `default`, `index` or `noindex`; then one boolean per flag of
 *                            `ROBOTS_FLAGS`.
 *     social         array   `title`, `description`, `image` (an address) and `image_id`.
 *
 * `write()` receives only the keys to change. A key that is left out keeps what is stored.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\SEO
 * @author MeuMouse.com
 */
abstract class Provider {

	/**
	 * Objects that carry SEO values.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const OBJECTS = array( 'post', 'term' );

	/**
	 * What robots can be told beyond indexing or not.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const ROBOTS_FLAGS = array( 'nofollow', 'noarchive', 'nosnippet', 'noimageindex' );

	/**
	 * How long a description is before search engines cut it.
	 *
	 * @since 2.1.0
	 * @var int
	 */
	const DESCRIPTION_LENGTH = 160;


	/**
	 * Slug of the provider: `rank-math`, `yoast`, `aioseo`.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	abstract public function id();


	/**
	 * Whether the plugin still has everything this class calls. A release that takes something away
	 * turns the integration off, and the screens send to the plugin's own editor instead.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	abstract public function is_available();


	/**
	 * Whether the plugin edits SEO values on objects of a kind.
	 *
	 * @since 2.1.0
	 * @param string $object One of `OBJECTS`.
	 * @param string $type Post type or taxonomy.
	 * @return bool
	 */
	abstract public function supports( $object, $type );


	/**
	 * Which parts of the form the current user may edit, by the plugin's own rules.
	 *
	 * @since 2.1.0
	 * @return array{general: bool, advanced: bool, social: bool}
	 */
	abstract public function sections();


	/**
	 * What the plugin has a place for.
	 *
	 * `robots_inherit` says what following the default takes along: `all` when the flags are then
	 * the post type's too, `index` when only indexing is. `robots_flags` is whether an object of
	 * that kind has the flags at all.
	 *
	 * @since 2.1.0
	 * @param string $object One of `OBJECTS`.
	 * @return array{focus_keyword: bool, cornerstone: bool, robots_inherit: string, robots_flags: bool}
	 */
	abstract public function features( $object );


	/**
	 * What is stored for an object, in the shape of the class description.
	 *
	 * @since 2.1.0
	 * @param string           $object One of `OBJECTS`.
	 * @param WP_Post|WP_Term  $subject The object.
	 * @return array
	 */
	abstract public function read( $object, $subject );


	/**
	 * Store values of an object.
	 *
	 * @since 2.1.0
	 * @param string           $object One of `OBJECTS`.
	 * @param WP_Post|WP_Term  $subject The object.
	 * @param array            $values Only the keys to change, already sanitized.
	 * @return true|WP_Error
	 */
	abstract public function write( $object, $subject, array $values );


	/**
	 * The title and description an object of a kind takes while its own are empty, variables
	 * unresolved.
	 *
	 * @since 2.1.0
	 * @param string $object One of `OBJECTS`.
	 * @param string $type Post type or taxonomy.
	 * @return array{title: string, description: string}
	 */
	abstract public function templates( $object, $type );


	/**
	 * Resolve the plugin's variables in a text, for an object.
	 *
	 * @since 2.1.0
	 * @param string           $text Text with variables.
	 * @param string           $object One of `OBJECTS`.
	 * @param WP_Post|WP_Term  $subject The object: a draft of the form may stand in for the stored one.
	 * @return string
	 */
	abstract public function render( $text, $object, $subject );


	/**
	 * The scores the plugin stored for an object.
	 *
	 * None of the three computes a score on the server: it is the result of the analysis their own
	 * editor ran in the browser the last time the object was saved there.
	 *
	 * @since 2.1.0
	 * @param string           $object One of `OBJECTS`.
	 * @param WP_Post|WP_Term  $subject The object.
	 * @return array[] Each with `id`, `label`, `value` (0 to 100, or null for none) and `band`
	 *                 (`good`, `ok`, `bad` or `none`).
	 */
	public function scores( $object, $subject ) {
		return array();
	}


	/**
	 * How the published content of some post types stands: how many items fall in each band of
	 * the plugin's main score, and how many have no description of their own.
	 *
	 * @since 2.1.0
	 * @param string[] $types Post types.
	 * @return array{total: int, scores: array{good: int, ok: int, bad: int, none: int}|null, missing_description: int}
	 *               `scores` is null while the plugin's analysis is off.
	 */
	abstract public function overview( array $types );


	/**
	 * The overview of a plugin that keeps the score and the description in post meta.
	 *
	 * One query: the rows are counted where they are, whatever the size of the site.
	 *
	 * @since 2.1.0
	 * @param string[] $types Post types.
	 * @param string   $score_key Meta key of the score.
	 * @param string   $description_key Meta key of the description.
	 * @param int      $ok Lowest score that is acceptable.
	 * @param int      $good Lowest score that is good.
	 * @param bool     $scored Whether the plugin's analysis is on.
	 * @return array
	 */
	protected static function overview_from_meta( array $types, $score_key, $description_key, $ok, $good, $scored ) {
		global $wpdb;

		if ( ! $types ) {
			return self::overview_of( null, $ok, $good, $scored );
		}

		$in = implode( ', ', array_fill( 0, count( $types ), '%s' ) );

		// phpcs:disable WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare, WordPress.DB.DirectDatabaseQuery -- the placeholders of the list are built above; counted live for the dashboard.
		$row = $wpdb->get_row(
			$wpdb->prepare(
				"SELECT COUNT(*) AS total,
					SUM( CAST( score.meta_value AS UNSIGNED ) >= %d ) AS good,
					SUM( CAST( score.meta_value AS UNSIGNED ) >= %d AND CAST( score.meta_value AS UNSIGNED ) < %d ) AS ok,
					SUM( CAST( score.meta_value AS UNSIGNED ) > 0 AND CAST( score.meta_value AS UNSIGNED ) < %d ) AS bad,
					SUM( description.meta_value IS NULL OR description.meta_value = '' ) AS missing
				FROM {$wpdb->posts} AS p
				LEFT JOIN {$wpdb->postmeta} AS score ON score.post_id = p.ID AND score.meta_key = %s
				LEFT JOIN {$wpdb->postmeta} AS description ON description.post_id = p.ID AND description.meta_key = %s
				WHERE p.post_status = 'publish' AND p.post_type IN ( {$in} )",
				array_merge( array( $good, $ok, $good, $ok, $score_key, $description_key ), array_values( $types ) )
			)
		);
		// phpcs:enable

		return self::overview_of( $row, $ok, $good, $scored );
	}


	/**
	 * The overview out of the row a count query answered.
	 *
	 * @since 2.1.0
	 * @param object|null $row `total`, `good`, `ok`, `bad` and `missing`, or null for nothing counted.
	 * @param int         $ok Lowest score that is acceptable.
	 * @param int         $good Lowest score that is good.
	 * @param bool        $scored Whether the plugin's analysis is on.
	 * @return array
	 */
	protected static function overview_of( $row, $ok, $good, $scored ) {
		$total = (int) ( $row->total ?? 0 );
		$counts = array( 'good' => (int) ( $row->good ?? 0 ), 'ok' => (int) ( $row->ok ?? 0 ), 'bad' => (int) ( $row->bad ?? 0 ) );
		$counts['none'] = max( 0, $total - array_sum( $counts ) );

		return array(
			'total' => $total,
			'scores' => $scored ? $counts : null,
			'missing_description' => (int) ( $row->missing ?? 0 ),
		);
	}


	/**
	 * What a search engine would show for an object: the title and the description with the
	 * variables resolved and the plugin's fallbacks applied.
	 *
	 * @since 2.1.0
	 * @param string           $object One of `OBJECTS`.
	 * @param WP_Post|WP_Term  $subject The object, or a draft of it.
	 * @param string           $title Title as typed.
	 * @param string           $description Description as typed.
	 * @return array{title: string, description: string}
	 */
	public function preview( $object, $subject, $title, $description ) {
		$type = 'term' === $object ? $subject->taxonomy : $subject->post_type;
		$templates = $this->templates( $object, $type );
		$description = '' !== $description ? $this->render( $description, $object, $subject ) : $this->fallback_description( $object, $subject, $templates['description'] );

		return array(
			'title' => self::plain( $this->render( '' !== $title ? $title : $templates['title'], $object, $subject ) ),
			'description' => self::plain( $description ),
		);
	}


	/**
	 * The description of an object that has none of its own: the template of its kind and, with
	 * that empty too, the start of what the object says — which is what a search engine picks.
	 *
	 * @since 2.1.0
	 * @param string           $object One of `OBJECTS`.
	 * @param WP_Post|WP_Term  $subject The object.
	 * @param string           $template Description template of its kind.
	 * @return string
	 */
	protected function fallback_description( $object, $subject, $template ) {
		$description = '' !== $template ? self::plain( $this->render( $template, $object, $subject ) ) : '';

		return '' !== $description ? $description : self::excerpt_of( $object, $subject );
	}


	/**
	 * The start of what an object says, cut where a search engine would cut it.
	 *
	 * @since 2.1.0
	 * @param string           $object One of `OBJECTS`.
	 * @param WP_Post|WP_Term  $subject The object.
	 * @return string
	 */
	protected static function excerpt_of( $object, $subject ) {
		if ( 'term' === $object ) {
			$text = (string) $subject->description;
		} else {
			$text = '' !== trim( (string) $subject->post_excerpt ) ? $subject->post_excerpt : strip_shortcodes( (string) $subject->post_content );
		}

		$text = self::plain( $text );

		if ( mb_strlen( $text ) <= self::DESCRIPTION_LENGTH ) {
			return $text;
		}

		return rtrim( mb_substr( $text, 0, self::DESCRIPTION_LENGTH - 1 ) ) . '…';
	}


	/**
	 * A text with no markup and no runs of white space.
	 *
	 * @since 2.1.0
	 * @param string $text Text.
	 * @return string
	 */
	protected static function plain( $text ) {
		return trim( (string) preg_replace( '/\s+/u', ' ', html_entity_decode( wp_strip_all_tags( (string) $text ), ENT_QUOTES, 'UTF-8' ) ) );
	}


	/**
	 * The band a score falls in.
	 *
	 * @since 2.1.0
	 * @param int|null $value Score, or null for none.
	 * @param int      $ok Lowest score that is acceptable.
	 * @param int      $good Lowest score that is good.
	 * @return string `good`, `ok`, `bad` or `none`.
	 */
	protected static function band( $value, $ok, $good ) {
		if ( null === $value || $value <= 0 ) {
			return 'none';
		}

		if ( $value >= $good ) {
			return 'good';
		}

		return $value >= $ok ? 'ok' : 'bad';
	}


	/**
	 * The values of an object nothing was stored for.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	public static function empty_values() {
		return array(
			'title' => '',
			'description' => '',
			'focus_keyword' => '',
			'cornerstone' => false,
			'canonical' => '',
			'robots' => array( 'index' => 'default' ) + array_fill_keys( self::ROBOTS_FLAGS, false ),
			'social' => array( 'title' => '', 'description' => '', 'image' => '', 'image_id' => 0 ),
		);
	}
}
