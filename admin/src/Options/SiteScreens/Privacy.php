<?php

namespace MeuMouse\Flexify_Dashboard\Options\SiteScreens;

use MeuMouse\Flexify_Dashboard\Options\SiteSettingsSchema as Schema;

use WP_Error;
use WP_Privacy_Policy_Content;

defined('ABSPATH') || exit;

/**
 * Class Privacy
 *
 * Settings → Privacy as data: which page is the privacy policy, creating one from WordPress's
 * template, and the texts WordPress and the plugins suggest for it.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Options\SiteScreens
 * @author MeuMouse.com
 */
class Privacy {

	// phpcs:disable WordPress.WP.I18n.MissingArgDomain -- the labels are core's own strings, translated by core.

	/**
	 * The groups of the screen.
	 *
	 * @since 2.1.0
	 * @return array[]
	 */
	public static function groups() {
		$pages = get_pages( array( 'post_status' => array( 'publish', 'draft' ) ) );
		$choices = array( '0' => __( '&mdash; Select &mdash;' ) );

		foreach ( (array) $pages as $page ) {
			$choices[ $page->ID ] = 'draft' === $page->post_status
				/* translators: %s: page title */
				? sprintf( __( '%s (draft)', 'flexify-dashboard' ), $page->post_title )
				: $page->post_title;
		}

		return array(
			array(
				'id'          => 'page',
				'title'       => __( 'Privacy Policy page', 'flexify-dashboard' ),
				'description' => __( 'As a website owner, you may need to follow national or international privacy laws. For example, you may need to create and display a privacy policy.' ),
				'fields'      => array(
					Schema::field(
						'wp_page_for_privacy_policy',
						'select',
						__( 'Privacy Policy page', 'flexify-dashboard' ),
						array(
							'value'       => (string) (int) get_option( 'wp_page_for_privacy_policy' ),
							'options'     => Schema::options( $choices ),
							'description' => __( 'WordPress links to it from the login and registration screens. Remember to add it to your menus too.', 'flexify-dashboard' ),
						)
					),
				),
			),
		);
	}

	// phpcs:enable WordPress.WP.I18n.MissingArgDomain


	/**
	 * The chosen page, for the links around the field.
	 *
	 * @since 2.1.0
	 * @return array|null `id`, `title`, `status`, `edit_url` and `view_url`, or null when none is set.
	 */
	public static function get_page() {
		$page = get_post( (int) get_option( 'wp_page_for_privacy_policy' ) );

		if ( ! $page || 'page' !== $page->post_type || 'trash' === $page->post_status ) {
			return null;
		}

		return array(
			'id'       => $page->ID,
			'title'    => get_the_title( $page ),
			'status'   => $page->post_status,
			'edit_url' => current_user_can( 'edit_post', $page->ID ) ? (string) get_edit_post_link( $page->ID, 'raw' ) : '',
			'view_url' => 'publish' === $page->post_status ? (string) get_permalink( $page ) : (string) get_preview_post_link( $page ),
		);
	}


	/**
	 * Create a draft page from WordPress's privacy policy template and make it the policy page.
	 *
	 * @since 2.1.0
	 * @return int|WP_Error The page id.
	 */
	public static function create_page() {
		if ( ! class_exists( 'WP_Privacy_Policy_Content' ) ) {
			require_once ABSPATH . 'wp-admin/includes/class-wp-privacy-policy-content.php';
		}

		$page_id = wp_insert_post(
			array(
				'post_title'   => __( 'Privacy Policy' ), // phpcs:ignore WordPress.WP.I18n.MissingArgDomain -- core's own title for this page.
				'post_status'  => 'draft',
				'post_type'    => 'page',
				'post_content' => WP_Privacy_Policy_Content::get_default_content(),
			),
			true
		);

		if ( is_wp_error( $page_id ) ) {
			return $page_id;
		}

		update_option( 'wp_page_for_privacy_policy', $page_id );

		return $page_id;
	}


	/**
	 * The policy texts WordPress and the plugins suggest.
	 *
	 * Plugins add theirs with `wp_add_privacy_policy_content()` on `admin_init`, so the list is only
	 * complete inside an admin request: the page prints it, the REST route does not have it.
	 *
	 * @since 2.1.0
	 * @return array[] Each with `source` (who suggests it) and `content` (HTML).
	 */
	public static function get_guide() {
		if ( ! class_exists( 'WP_Privacy_Policy_Content' ) ) {
			require_once ABSPATH . 'wp-admin/includes/class-wp-privacy-policy-content.php';
		}

		$guide = array();

		foreach ( (array) WP_Privacy_Policy_Content::get_suggested_policy_text() as $section ) {
			// A text whose plugin was removed stays listed by core until dismissed; it is not a suggestion.
			if ( ! empty( $section['removed'] ) || empty( $section['policy_text'] ) ) {
				continue;
			}

			$guide[] = array(
				'source'  => wp_strip_all_tags( (string) ( $section['plugin_name'] ?? '' ) ),
				'content' => wp_kses_post( (string) $section['policy_text'] ),
			);
		}

		return $guide;
	}
}
