<?php

namespace MeuMouse\Flexify_Dashboard\Pages;

use MeuMouse\Flexify_Dashboard\Options\Settings;

use WP_Taxonomy;

defined('ABSPATH') || exit;

/**
 * Class TaxonomiesPage
 *
 * Replaces the terms screen of a taxonomy (`edit-tags.php`) — categories, tags and the taxonomies
 * plugins register — and sends the single-term screen (`term.php`) to it.
 *
 * The taxonomies of the store's products keep their native screen: WooCommerce draws its own fields
 * there (thumbnail, display type), and the store module has its own screens for them.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages
 * @author MeuMouse.com
 */
class TaxonomiesPage extends ModernScreen {

	/**
	 * Option that turns the screen on.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	public const OPTION = 'use_modern_taxonomies';

	/**
	 * The taxonomy of the current request.
	 *
	 * @since 2.1.0
	 * @var WP_Taxonomy|null
	 */
	private $taxonomy = null;


	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'load-edit-tags.php', array( $this, 'maybe_take_over' ) );
		add_action( 'load-term.php', array( $this, 'maybe_redirect_term' ) );
	}


	/**
	 * Whether the screen is on. On unless the setting was turned off.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	public static function is_enabled() {
		return false !== Settings::get_setting( self::OPTION, true );
	}


	/**
	 * The taxonomy the request is about, when this screen is the one to draw it.
	 *
	 * @since 2.1.0
	 * @return WP_Taxonomy|null
	 */
	private function claimed_taxonomy() {
		if ( self::is_classic_requested() || ! self::is_enabled() ) {
			return null;
		}

		// The native form posts to this same file; let WordPress handle it.
		if ( isset( $_SERVER['REQUEST_METHOD'] ) && 'GET' !== $_SERVER['REQUEST_METHOD'] ) { // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
			return null;
		}

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$taxonomy = get_taxonomy( isset( $_GET['taxonomy'] ) ? sanitize_key( wp_unslash( $_GET['taxonomy'] ) ) : 'post_tag' );

		if ( ! $taxonomy || ! $taxonomy->show_ui || ! current_user_can( $taxonomy->cap->manage_terms ) ) {
			return null;
		}

		if ( self::belongs_to_store( $taxonomy ) ) {
			return null;
		}

		return $taxonomy;
	}


	/**
	 * Whether a taxonomy is only about the store's products.
	 *
	 * @since 2.1.0
	 * @param WP_Taxonomy $taxonomy Taxonomy.
	 * @return bool
	 */
	public static function belongs_to_store( WP_Taxonomy $taxonomy ) {
		return array( 'product' ) === array_values( (array) $taxonomy->object_type );
	}


	/**
	 * Take over the terms list.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function maybe_take_over() {
		$taxonomy = $this->claimed_taxonomy();

		// A bulk action or a delete link of the native table also arrives here as a GET.
		if ( ! $taxonomy || isset( $_GET['action'] ) || isset( $_GET['delete_tags'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			return;
		}

		$this->taxonomy = $taxonomy;
		$this->take_over();
	}


	/**
	 * Send the native single-term screen to the term inside this one.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function maybe_redirect_term() {
		$taxonomy = $this->claimed_taxonomy();
		$term_id = isset( $_GET['tag_ID'] ) ? absint( $_GET['tag_ID'] ) : 0; // phpcs:ignore WordPress.Security.NonceVerification.Recommended

		if ( ! $taxonomy || ! $term_id ) {
			return;
		}

		wp_safe_redirect( self::get_list_url( $taxonomy ) . '#/term/' . $term_id );
		exit;
	}


	/**
	 * Address of the terms screen of a taxonomy.
	 *
	 * @since 2.1.0
	 * @param WP_Taxonomy $taxonomy Taxonomy.
	 * @return string
	 */
	private static function get_list_url( WP_Taxonomy $taxonomy ) {
		$args = array( 'taxonomy' => $taxonomy->name );
		$post_type = isset( $_GET['post_type'] ) ? sanitize_key( wp_unslash( $_GET['post_type'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended

		if ( $post_type && in_array( $post_type, (array) $taxonomy->object_type, true ) ) {
			$args['post_type'] = $post_type;
		}

		return add_query_arg( $args, admin_url( 'edit-tags.php' ) );
	}


	/**
	 * What the screen needs to know about the taxonomy.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	protected function get_boot_json() {
		$taxonomy = $this->taxonomy;
		$post_type = isset( $_GET['post_type'] ) ? sanitize_key( wp_unslash( $_GET['post_type'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended

		if ( ! $post_type || ! in_array( $post_type, (array) $taxonomy->object_type, true ) ) {
			$post_type = (string) ( $taxonomy->object_type[0] ?? 'post' );
		}

		// Where "12 posts" leads: the posts list filtered by the term.
		$posts_url = 'attachment' === $post_type ? admin_url( 'upload.php' ) : add_query_arg( 'post_type', $post_type, admin_url( 'edit.php' ) );

		return array(
			'name'          => $taxonomy->name,
			'labels'        => array(
				'name'          => $taxonomy->labels->name,
				'singular_name' => $taxonomy->labels->singular_name,
				'add_new_item'  => $taxonomy->labels->add_new_item,
				'edit_item'     => $taxonomy->labels->edit_item,
				'search_items'  => $taxonomy->labels->search_items,
				'not_found'     => $taxonomy->labels->not_found,
				'parent_item'   => $taxonomy->labels->parent_item,
			),
			'hierarchical'  => (bool) $taxonomy->hierarchical,
			// `wp/v2` when the taxonomy has a route there, the panel's own when it has none.
			'rest'          => $taxonomy->show_in_rest
				? array( 'namespace' => $taxonomy->rest_namespace ? $taxonomy->rest_namespace : 'wp/v2', 'base' => $taxonomy->rest_base ? $taxonomy->rest_base : $taxonomy->name )
				: array( 'namespace' => 'flexify-dashboard/v1', 'base' => 'terms/' . $taxonomy->name ),
			'can'           => array(
				'edit'   => current_user_can( $taxonomy->cap->edit_terms ),
				'delete' => current_user_can( $taxonomy->cap->delete_terms ),
			),
			'default_term'  => self::get_default_term( $taxonomy ),
			'public'        => (bool) $taxonomy->public,
			'posts_url'     => $posts_url,
			'query_var'     => $taxonomy->query_var ? (string) $taxonomy->query_var : '',
			'plugin_extras' => self::get_plugin_extras( $taxonomy ),
		);
	}


	/**
	 * The term WordPress falls back to and refuses to delete, when the taxonomy has one.
	 *
	 * @since 2.1.0
	 * @param WP_Taxonomy $taxonomy Taxonomy.
	 * @return int Term id, or 0.
	 */
	private static function get_default_term( WP_Taxonomy $taxonomy ) {
		$option = 'category' === $taxonomy->name ? 'default_category' : 'default_term_' . $taxonomy->name;

		return (int) get_option( $option );
	}


	/**
	 * What plugins add to the native screen that the panel cannot draw: form fields echoed by a
	 * hook, and columns whose cells are markup.
	 *
	 * @since 2.1.0
	 * @param WP_Taxonomy $taxonomy Taxonomy.
	 * @return array { @type bool $fields Whether a plugin adds form fields. @type string[] $columns Titles of added columns. }
	 */
	private static function get_plugin_extras( WP_Taxonomy $taxonomy ) {
		$native = array( 'cb', 'name', 'description', 'slug', 'posts', 'links' );
		$columns = array();

		/** This filter is documented in wp-admin/includes/class-wp-list-table.php */
		foreach ( (array) apply_filters( "manage_edit-{$taxonomy->name}_columns", array() ) as $key => $title ) {
			if ( ! in_array( $key, $native, true ) && '' !== trim( wp_strip_all_tags( (string) $title ) ) ) {
				$columns[] = wp_strip_all_tags( (string) $title );
			}
		}

		return array(
			'fields'  => has_action( "{$taxonomy->name}_add_form_fields" ) || has_action( "{$taxonomy->name}_edit_form_fields" ) || has_action( "{$taxonomy->name}_edit_form" ),
			'columns' => $columns,
		);
	}


	/**
	 * Core's scripts for the native add-term form and its inline edit.
	 *
	 * @since 2.1.0
	 * @return string[]
	 */
	protected function get_native_scripts() {
		return array( 'admin-tags', 'inline-edit-tax' );
	}


	/**
	 * Vite entry file.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_entry() {
		return 'entries/taxonomies.ts';
	}


	/**
	 * Stylesheet used when the manifest names none.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_stylesheet() {
		return 'taxonomies.css';
	}


	/**
	 * Mount element ID.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_mount_id() {
		return 'fd-taxonomies-page';
	}
}
