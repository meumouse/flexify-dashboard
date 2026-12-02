<?php

namespace MeuMouse\Flexify_Dashboard\Options\SiteScreens;

use MeuMouse\Flexify_Dashboard\Options\SiteSettingsSchema as Schema;

defined('ABSPATH') || exit;

/**
 * Class Permalinks
 *
 * Settings → Permalinks as data, and its save.
 *
 * This screen does not go through `options.php`: the native one sets the structure on `WP_Rewrite`,
 * flushes the rewrite rules and, on Apache, writes the `.htaccess` file. The save here does the same
 * steps, in the same order.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Options\SiteScreens
 * @author MeuMouse.com
 */
class Permalinks {

	/**
	 * The structure tags a custom structure is built from.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	private const TAGS = array( '%year%', '%monthnum%', '%day%', '%hour%', '%minute%', '%second%', '%post_id%', '%postname%', '%category%', '%author%' );

	// phpcs:disable WordPress.WP.I18n.MissingArgDomain -- the labels are core's own strings, translated by core.

	/**
	 * The groups of the screen.
	 *
	 * @since 2.1.0
	 * @return array[]
	 */
	public static function groups() {
		self::load_admin();

		$home = untrailingslashit( home_url() );
		// Without URL rewriting the pretty structures still work behind `index.php`.
		$prefix = got_url_rewrite() ? '' : '/index.php';
		$sample = _x( 'sample-post', 'sample permalink structure' );

		$structures = array(
			array( '', __( 'Plain' ), $home . '/?p=123' ),
			array( $prefix . '/%year%/%monthnum%/%day%/%postname%/', __( 'Day and name' ), $home . $prefix . '/' . gmdate( 'Y/m/d' ) . '/' . $sample . '/' ),
			array( $prefix . '/%year%/%monthnum%/%postname%/', __( 'Month and name' ), $home . $prefix . '/' . gmdate( 'Y/m' ) . '/' . $sample . '/' ),
			array( $prefix . '/' . _x( 'archives', 'sample permalink base' ) . '/%post_id%', __( 'Numeric' ), $home . $prefix . '/' . _x( 'archives', 'sample permalink base' ) . '/123' ),
			array( $prefix . '/%postname%/', __( 'Post name' ), $home . $prefix . '/' . $sample . '/' ),
		);

		$presets = array();

		foreach ( $structures as $structure ) {
			$presets[] = array(
				'value' => $structure[0],
				'label' => $structure[1] . ' (' . $structure[2] . ')',
			);
		}

		$structure = array(
			Schema::field(
				'permalink_structure',
				'preset',
				__( 'Permalink structure' ),
				array(
					'options'          => $presets,
					'customAttributes' => array( 'tags' => self::TAGS ),
					'confirm'          => __( 'Changing the structure changes the address of every post. Links to the old addresses stop working unless something redirects them.', 'flexify-dashboard' ),
				)
			),
		);

		$bases = array(
			Schema::field( 'category_base', 'text', __( 'Category base' ) ),
			Schema::field( 'tag_base', 'text', __( 'Tag base' ) ),
		);

		$rules = self::manual_rules();

		if ( '' !== $rules ) {
			$structure[] = Schema::field(
				'htaccess_rules',
				'textarea',
				__( 'Rules for the .htaccess file', 'flexify-dashboard' ),
				array(
					'value'       => $rules,
					'disabled'    => true,
					'description' => __( 'WordPress could not write the .htaccess file, so the links above do not work yet. Copy these rules into the file, at the root of the site.', 'flexify-dashboard' ),
				)
			);
		}

		return array(
			array( 'id' => 'structure', 'title' => __( 'Common Settings' ), 'description' => '', 'fields' => $structure ),
			array(
				'id'          => 'bases',
				'title'       => __( 'Optional' ),
				'description' => __( 'Custom bases for the category and tag addresses. Left empty, the defaults are used.', 'flexify-dashboard' ),
				'fields'      => $bases,
			),
		);
	}

	// phpcs:enable WordPress.WP.I18n.MissingArgDomain


	/**
	 * Store the structure and the bases, and rewrite the rules.
	 *
	 * @since 2.1.0
	 * @param array $values Field id => value.
	 * @return array<string, string> Field id => error message.
	 */
	public static function save( array $values ) {
		global $wp_rewrite;

		self::load_admin();

		$blog_prefix = is_multisite() && ! is_subdomain_install() && is_main_site() && str_starts_with( (string) get_option( 'permalink_structure' ), '/blog/' ) ? '/blog' : '';
		$errors = array();

		if ( array_key_exists( 'permalink_structure', $values ) ) {
			$structure = sanitize_option( 'permalink_structure', (string) $values['permalink_structure'] );

			if ( '' !== $structure ) {
				$structure = $blog_prefix . preg_replace( '#/+#', '/', '/' . str_replace( '#', '', $structure ) );

				// A structure with no tag sends every post to the same address.
				if ( ! preg_match( '/%[a-z_]+%/', $structure ) ) {
					$errors['permalink_structure'] = __( 'A structure needs at least one tag, such as %postname%.', 'flexify-dashboard' );
				}
			}

			if ( ! isset( $errors['permalink_structure'] ) ) {
				$wp_rewrite->set_permalink_structure( $structure );
			}
		}

		foreach ( array( 'category_base' => 'set_category_base', 'tag_base' => 'set_tag_base' ) as $option => $setter ) {
			if ( ! array_key_exists( $option, $values ) ) {
				continue;
			}

			$base = sanitize_option( $option, (string) $values[ $option ] );

			if ( '' !== $base ) {
				$base = $blog_prefix . preg_replace( '#/+#', '/', '/' . str_replace( '#', '', $base ) );
			}

			$wp_rewrite->$setter( $base );
		}

		flush_rewrite_rules();

		return $errors;
	}


	/**
	 * The rewrite rules to paste by hand: only on Apache, with pretty links on, when WordPress
	 * cannot write the file and what is in it is not what the structure needs.
	 *
	 * @since 2.1.0
	 * @return string The rules, or '' when there is nothing to do by hand.
	 */
	private static function manual_rules() {
		global $wp_rewrite, $is_nginx, $is_caddy;

		if ( is_multisite() || $is_nginx || ! empty( $is_caddy ) || iis7_supports_permalinks() ) {
			return '';
		}

		if ( ! get_option( 'permalink_structure' ) || $wp_rewrite->using_index_permalinks() ) {
			return '';
		}

		$file = get_home_path() . '.htaccess';

		if ( ( ! file_exists( $file ) && is_writable( get_home_path() ) ) || is_writable( $file ) ) {
			return '';
		}

		$wanted = array_filter( explode( "\n", $wp_rewrite->mod_rewrite_rules() ) );
		$current = array_filter( extract_from_markers( $file, 'WordPress' ) );

		return $wanted === $current ? '' : implode( "\n", $wanted );
	}


	/**
	 * Load what the rewrite code needs from wp-admin: this also runs for the REST route.
	 *
	 * `WP_Rewrite::flush_rules()` writes the `.htaccess` only when `save_mod_rewrite_rules()`
	 * exists, and that is an admin function.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	private static function load_admin() {
		require_once ABSPATH . 'wp-admin/includes/file.php';
		require_once ABSPATH . 'wp-admin/includes/misc.php';
	}
}
