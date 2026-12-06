<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\SEO;

defined('ABSPATH') || exit;

/**
 * Class Providers
 *
 * Which SEO plugin the site runs, and the class that talks to it.
 *
 * Two questions are kept apart on purpose. `running()` is whether a plugin is loaded: from that
 * moment it prints its own tags on the front end, so the panel's own must stop. `active()` is
 * whether the panel can also read and write what the plugin stores, which a release of the plugin
 * may take away without the plugin going anywhere.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\SEO
 * @author MeuMouse.com
 */
class Providers {

	/**
	 * The plugins the panel knows, in the order one is chosen when several run: a constant each
	 * defines while loading, the class that talks to it, and the folders its files are served from
	 * (the free and the paid version).
	 *
	 * @since 2.1.0
	 * @var array<string, array{name: string, constant: string, class: string, folders: string[]}>
	 */
	const PLUGINS = array(
		'rank-math' => array(
			'name' => 'Rank Math',
			'constant' => 'RANK_MATH_VERSION',
			'class' => RankMath::class,
			'folders' => array( 'seo-by-rank-math', 'seo-by-rank-math-pro' ),
		),
		'yoast' => array(
			'name' => 'Yoast SEO',
			'constant' => 'WPSEO_VERSION',
			'class' => Yoast::class,
			'folders' => array( 'wordpress-seo', 'wordpress-seo-premium' ),
		),
		'aioseo' => array(
			'name' => 'All in One SEO',
			'constant' => 'AIOSEO_VERSION',
			'class' => AIOSEO::class,
			'folders' => array( 'all-in-one-seo-pack', 'all-in-one-seo-pack-pro' ),
		),
	);

	/**
	 * The provider of this request, once looked for (`false` for none).
	 *
	 * @since 2.1.0
	 * @var Provider|false|null
	 */
	private static $active = null;


	/**
	 * Whether any SEO plugin is loaded, doing its work or not.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	public static function loaded() {
		foreach ( self::PLUGINS as $plugin ) {
			if ( defined( $plugin['constant'] ) ) {
				return true;
			}
		}

		return false;
	}


	/**
	 * Ids of the SEO plugins that are loaded and doing their work, in the order of `PLUGINS`.
	 *
	 * @since 2.1.0
	 * @return string[]
	 */
	public static function running() {
		$running = array();

		foreach ( self::PLUGINS as $id => $plugin ) {
			if ( defined( $plugin['constant'] ) && self::has_started( $id ) ) {
				$running[] = $id;
			}
		}

		/**
		 * Filters the SEO plugins the panel takes as running.
		 *
		 * @since 2.1.0
		 * @param string[] $running Ids, among the keys of `Providers::PLUGINS`.
		 */
		return array_values( array_intersect( (array) apply_filters( 'flexify-dashboard/seo/running', $running ), array_keys( self::PLUGINS ) ) ); // phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
	}


	/**
	 * Whether a plugin that is loaded is also doing its work.
	 *
	 * Rank Math stops right after loading on a site whose owner neither connected an account nor
	 * skipped that step: no module, no variable and no tag on the front end until then. It is as
	 * good as not there, and the panel's own SEO fields keep working.
	 *
	 * @since 2.1.0
	 * @param string $id One of the keys of `PLUGINS`.
	 * @return bool
	 */
	private static function has_started( $id ) {
		if ( 'rank-math' !== $id || ! is_callable( array( '\RankMath\Helper', 'is_plugin_ready' ) ) ) {
			return true;
		}

		return (bool) \RankMath\Helper::is_plugin_ready();
	}


	/**
	 * Handles of the scripts on the page that come from an SEO plugin.
	 *
	 * Each of them drives its own box on the native editors — of a post, of a term — and reads
	 * data that box prints. On a screen the panel replaced there is no box, and the script stops
	 * with an error in the console. A plugin that is loaded counts, started or not.
	 *
	 * @since 2.1.0
	 * @return string[]
	 */
	public static function script_handles() {
		$folders = array();

		foreach ( self::PLUGINS as $plugin ) {
			if ( defined( $plugin['constant'] ) ) {
				$folders = array_merge( $folders, $plugin['folders'] );
			}
		}

		if ( ! $folders ) {
			return array();
		}

		$scripts = wp_scripts();
		$handles = array();

		foreach ( $scripts->queue as $handle ) {
			$source = isset( $scripts->registered[ $handle ] ) ? (string) $scripts->registered[ $handle ]->src : '';

			foreach ( $folders as $folder ) {
				if ( false !== strpos( $source, '/plugins/' . $folder . '/' ) ) {
					$handles[] = $handle;
					break;
				}
			}
		}

		return $handles;
	}


	/**
	 * Name of a plugin.
	 *
	 * @since 2.1.0
	 * @param string $id One of the keys of `PLUGINS`.
	 * @return string
	 */
	public static function name( $id ) {
		return self::PLUGINS[ $id ]['name'] ?? '';
	}


	/**
	 * The provider the panel reads and writes through: the one of the first plugin running, when
	 * that plugin still has what the provider calls. Never the one of a second plugin — the first
	 * is the one printing the tags a visitor gets.
	 *
	 * @since 2.1.0
	 * @return Provider|null
	 */
	public static function active() {
		if ( null === self::$active ) {
			$id = self::running()[0] ?? '';
			$class = self::PLUGINS[ $id ]['class'] ?? '';
			$provider = $class && class_exists( $class ) ? new $class() : null;

			self::$active = $provider && $provider->is_available() ? $provider : false;
		}

		return self::$active ? self::$active : null;
	}
}
