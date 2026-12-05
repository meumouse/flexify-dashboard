<?php

namespace MeuMouse\Flexify_Dashboard\Pages;

use MeuMouse\Flexify_Dashboard\Options\Settings;

use WP_Query;
use WP_Screen;

defined('ABSPATH') || exit;

/**
 * Class PostsList
 *
 * Handle the custom implementation of the WordPress admin posts list page.
 *
 * @since 2.0.0
 * @package MeuMouse\Flexify_Dashboard\Pages
 * @author MeuMouse.com
 */
class PostsList extends ModernScreen {

	/**
	 * Constructor.
	 *
	 * Register hooks for the posts list page.
	 *
	 * @since 2.0.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'load-edit.php', array( $this, 'init_posts_page' ) );
		// add_action( 'load-edit-comments.php', array( $this, 'init_comments_page' ) );
	}


	/**
	 * Initialize the custom posts page implementation.
	 *
	 * @since 2.0.0
	 * @return void
	 */
	public function init_posts_page() {
		if ( self::is_classic_requested() || Settings::is_enabled( 'use_classic_post_tables' ) ) {
			return;
		}

		$screen = get_current_screen();

		if ( ! $screen instanceof WP_Screen ) {
			return;
		}

		global $wp_post_types;

		if ( in_array( $screen->post_type, array( 'product' ), true ) ) {
			return;
		}

		if (
			'edit' === $screen->base &&
			isset( $wp_post_types[ $screen->post_type ] ) &&
			! empty( $wp_post_types[ $screen->post_type ]->show_in_rest ) &&
			! empty( $wp_post_types[ $screen->post_type ]->rest_base )
		) {
			$this->prevent_default_loading();
			$this->take_over();
		}
	}


	/**
	 * Initialize the custom comments page implementation.
	 *
	 * @since 2.0.0
	 * @return void
	 */
	public function init_comments_page() {
		$screen = get_current_screen();

		if ( ! $screen instanceof WP_Screen ) {
			return;
		}

		if ( 'edit-comments' === $screen->base ) {
			$this->prevent_default_loading();
			$this->take_over();
		}
	}


	/**
	 * Get the Vite entry of this screen.
	 *
	 * @since 4.0.0
	 * @return string
	 */
	protected function get_entry() {
		return 'entries/posts.ts';
	}


	/**
	 * Stylesheet used when the manifest names none.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_stylesheet() {
		return 'posts.css';
	}


	/**
	 * Mount element ID.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_mount_id() {
		return 'fd-posts-page';
	}


	/**
	 * Id of the script tag, which the entry looks for by name.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_script_id() {
		return 'fd-posts-script';
	}


	/**
	 * What the list needs to know about the post type, on the script tag.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	protected function get_script_attributes() {
		$post_type = self::get_current_post_type();

		return array(
			'supports_categories' => is_object_in_taxonomy( $post_type, 'category' ) ? 'true' : 'false',
			'supports_tags'       => is_object_in_taxonomy( $post_type, 'post_tag' ) ? 'true' : 'false',
			'post_statuses'       => wp_json_encode( self::get_post_type_statuses( $post_type ) ),
			// Only blog posts are written in the panel's editor; every other type keeps its own.
			'modern_editor'       => 'post' === $post_type && ContentRedirects::is_post_editor_enabled() ? 'true' : 'false',
		);
	}


	/**
	 * Get the current post type from the request.
	 *
	 * @since 2.0.0
	 * @return string
	 */
	private static function get_current_post_type() {
		$post_type = isset( $_GET['post_type'] ) ? sanitize_key( wp_unslash( $_GET['post_type'] ) ) : 'post';

		return empty( $post_type ) ? 'post' : $post_type;
	}


	/**
	 * Get unique available post statuses for a given post type.
	 *
	 * Only statuses that are safe to use with the REST API
	 * and visible in the admin list are included.
	 *
	 * @since 2.0.0
	 * @param string $post_type The post type slug.
	 * @return array
	 */
	private static function get_post_type_statuses( $post_type ) {
		$statuses         = get_post_stati( array(), 'objects' );
		$post_type_object = get_post_type_object( $post_type );

		if ( ! $post_type_object || empty( $post_type_object->cap->edit_private_posts ) ) {
			return array();
		}

		$rest_safe_statuses = array( 'publish', 'future', 'draft', 'private' );
		$available_statuses = array();

		foreach ( $statuses as $status ) {
			if ( ! empty( $status->internal ) ) {
				continue;
			}

			if ( ! in_array( $status->name, $rest_safe_statuses, true ) && ( empty( $status->show_in_rest ) || ! $status->show_in_rest ) ) {
				continue;
			}

			if ( ! $status->show_in_admin_all_list && ! current_user_can( $post_type_object->cap->edit_private_posts ) ) {
				continue;
			}

			$available_statuses[ $status->name ] = array(
				'label' => $status->label,
				'value' => $status->name,
			);
		}

		return array_values( $available_statuses );
	}


	/**
	 * Prevent WordPress from loading default posts page components.
	 *
	 * @since 2.0.0
	 * @return void
	 */
	private function prevent_default_loading() {
		remove_action( 'admin_init', '_wp_admin_bar_init' );
		remove_action( 'admin_init', 'wp_admin_bar_init' );

		add_filter( 'pre_get_posts', array( $this, 'modify_main_query' ) );
	}


	/**
	 * Modify the main query to prevent post loading.
	 *
	 * @since 2.0.0
	 * @param WP_Query $query The WordPress query object.
	 * @return WP_Query
	 */
	public function modify_main_query( $query ) {
		if ( $query instanceof WP_Query && $query->is_main_query() && is_admin() ) {
			$query->set( 'posts_per_page', 0 );
			$query->set( 'no_found_rows', true );
		}

		return $query;
	}
}
