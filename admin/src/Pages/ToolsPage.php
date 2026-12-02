<?php

namespace MeuMouse\Flexify_Dashboard\Pages;

use MeuMouse\Flexify_Dashboard\Options\Settings;

defined('ABSPATH') || exit;

/**
 * Class ToolsPage
 *
 * Replaces Tools → Available Tools, Import and Export.
 *
 * Each is its own page load, as in WordPress, and prints what it needs: the choices of the export
 * (months with content, authors, statuses) and the importers plugins registered — importers are
 * registered inside wp-admin, so a REST route would not know them.
 *
 * Two things stay native on purpose. The export file itself is `export.php?download=true&…`, built
 * by core from the filters in the address: this screen only assembles that address. And running an
 * importer is the importer's own screen (`admin.php?import=…`), which belongs to its plugin.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages
 * @author MeuMouse.com
 */
class ToolsPage extends ModernScreen {

	/**
	 * Option that turns the screens on.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	public const OPTION = 'use_modern_tools';

	/**
	 * The views: id => native file and the capability it asks for.
	 *
	 * @since 2.1.0
	 * @var array<string, array{0: string, 1: string}>
	 */
	private const VIEWS = array(
		'tools'  => array( 'tools.php', 'edit_posts' ),
		'import' => array( 'import.php', 'import' ),
		'export' => array( 'export.php', 'export' ),
	);

	/**
	 * The view of the current request.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private $view = 'tools';


	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		foreach ( self::VIEWS as $view => $screen ) {
			add_action(
				'load-' . $screen[0],
				function () use ( $view ) {
					$this->maybe_take_over( $view );
				}
			);
		}
	}


	/**
	 * Take over a view, on a plain visit.
	 *
	 * @since 2.1.0
	 * @param string $view View id.
	 * @return void
	 */
	private function maybe_take_over( $view ) {
		if ( self::is_classic_requested() || false === Settings::get_setting( self::OPTION, true ) || ! current_user_can( self::VIEWS[ $view ][1] ) ) {
			return;
		}

		if ( isset( $_SERVER['REQUEST_METHOD'] ) && 'GET' !== $_SERVER['REQUEST_METHOD'] ) { // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
			return;
		}

		// phpcs:disable WordPress.Security.NonceVerification.Recommended
		// The export file is this same address with `download`; a plugin's page under Tools has `page`;
		// `import` names an importer to run.
		if ( isset( $_GET['download'] ) || isset( $_GET['page'] ) || isset( $_GET['import'] ) ) {
			return;
		}
		// phpcs:enable

		$this->view = $view;
		$this->take_over();
	}


	/**
	 * The data of the view.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	protected function get_boot_json() {
		$tabs = array();

		// phpcs:disable WordPress.WP.I18n.MissingArgDomain -- labels of core, translated by core.
		$labels = array(
			'tools'  => __( 'Available Tools' ),
			'import' => __( 'Import' ),
			'export' => __( 'Export' ),
		);
		// phpcs:enable

		foreach ( self::VIEWS as $view => $screen ) {
			if ( current_user_can( $screen[1] ) ) {
				$tabs[] = array(
					'id'    => $view,
					'label' => $labels[ $view ],
					'url'   => admin_url( $screen[0] ),
				);
			}
		}

		$boot = array(
			'view' => $this->view,
			'tabs' => $tabs,
		);

		if ( 'export' === $this->view ) {
			return $boot + self::get_export();
		}

		if ( 'import' === $this->view ) {
			return $boot + array( 'importers' => self::get_importers() );
		}

		return $boot + array(
			'links'        => self::get_links(),
			// `tool_box` is where plugins print their own cards on the native screen.
			'plugin_tools' => (bool) has_action( 'tool_box' ),
		);
	}


	/**
	 * Where the other tools of WordPress are, for who may use each.
	 *
	 * @since 2.1.0
	 * @return array[] Each with `id` and `url`.
	 */
	private static function get_links() {
		$links = array(
			'site-health' => array( 'site-health.php', 'view_site_health_checks' ),
			'export-data' => array( 'export-personal-data.php', 'export_others_personal_data' ),
			'erase-data'  => array( 'erase-personal-data.php', 'erase_others_personal_data' ),
		);

		$allowed = array();

		foreach ( $links as $id => $link ) {
			if ( current_user_can( $link[1] ) ) {
				$allowed[] = array(
					'id'  => $id,
					'url' => admin_url( $link[0] ),
				);
			}
		}

		return $allowed;
	}


	/**
	 * What the export can be narrowed by.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	private static function get_export() {
		global $wpdb;

		// phpcs:disable WordPress.WP.I18n.MissingArgDomain -- labels of core, translated by core.
		$types = array(
			array( 'value' => 'all', 'label' => __( 'All content' ), 'filters' => array() ),
			array( 'value' => 'posts', 'label' => _x( 'Posts', 'post type general name' ), 'filters' => array( 'category', 'author', 'dates', 'status' ), 'months' => self::get_months( 'post' ), 'authors' => self::get_authors( 'post' ) ),
			array( 'value' => 'pages', 'label' => __( 'Pages' ), 'filters' => array( 'author', 'dates', 'status' ), 'months' => self::get_months( 'page' ), 'authors' => self::get_authors( 'page' ) ),
		);

		foreach ( get_post_types( array( '_builtin' => false, 'can_export' => true ), 'objects' ) as $type ) {
			$types[] = array( 'value' => $type->name, 'label' => $type->label, 'filters' => array() );
		}

		$types[] = array( 'value' => 'attachment', 'label' => __( 'Media' ), 'filters' => array( 'dates' ), 'months' => self::get_months( 'attachment' ) );
		// phpcs:enable

		$statuses = array();

		foreach ( get_post_stati( array( 'internal' => false ), 'objects' ) as $status ) {
			$statuses[] = array( 'value' => $status->name, 'label' => $status->label );
		}

		$categories = array();

		foreach ( get_categories( array( 'hide_empty' => false ) ) as $category ) {
			$categories[] = array( 'value' => (string) $category->term_id, 'label' => $category->name );
		}

		return array(
			'download_url' => admin_url( 'export.php' ),
			'types'        => $types,
			'statuses'     => $statuses,
			'categories'   => $categories,
		);
	}


	/**
	 * The months a post type has content in, newest first — what core offers as the date range.
	 *
	 * @since 2.1.0
	 * @param string $post_type Post type.
	 * @return array[] Each with `value` (`2026-12`) and `label`.
	 */
	private static function get_months( $post_type ) {
		global $wpdb, $wp_locale;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- the same query `export_date_options()` runs.
		$rows = $wpdb->get_results( $wpdb->prepare( "SELECT DISTINCT YEAR( post_date ) AS year, MONTH( post_date ) AS month FROM $wpdb->posts WHERE post_type = %s AND post_status != 'auto-draft' ORDER BY post_date DESC", $post_type ) );
		$months = array();

		foreach ( (array) $rows as $row ) {
			if ( 0 === (int) $row->year ) {
				continue;
			}

			$month = zeroise( $row->month, 2 );

			$months[] = array(
				'value' => $row->year . '-' . $month,
				'label' => $wp_locale->get_month( $month ) . ' ' . $row->year,
			);
		}

		return $months;
	}


	/**
	 * The users who wrote something of a post type.
	 *
	 * @since 2.1.0
	 * @param string $post_type Post type.
	 * @return array[] Each with `value` (user id) and `label`.
	 */
	private static function get_authors( $post_type ) {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- the same query the native screen runs.
		$ids = array_filter( array_map( 'absint', (array) $wpdb->get_col( $wpdb->prepare( "SELECT DISTINCT post_author FROM {$wpdb->posts} WHERE post_type = %s", $post_type ) ) ) );
		$authors = array();

		foreach ( $ids ? get_users( array( 'include' => $ids, 'orderby' => 'display_name' ) ) : array() as $user ) {
			$authors[] = array(
				'value' => (string) $user->ID,
				'label' => sprintf( '%1$s (%2$s)', $user->display_name, $user->user_login ),
			);
		}

		return $authors;
	}


	/**
	 * The importers: the ones plugins registered, then the popular ones that are not installed.
	 *
	 * @since 2.1.0
	 * @return array[] Each with `id`, `name`, `description`, and either `run_url` or `plugin` (the slug to install).
	 */
	private static function get_importers() {
		require_once ABSPATH . 'wp-admin/includes/import.php';
		require_once ABSPATH . 'wp-admin/includes/plugin.php';

		$importers = array();

		foreach ( (array) get_importers() as $id => $data ) {
			$importers[ $id ] = array(
				'id'          => (string) $id,
				'name'        => wp_strip_all_tags( (string) $data[0] ),
				'description' => wp_strip_all_tags( (string) $data[1] ),
				'run_url'     => add_query_arg( 'import', $id, admin_url( 'admin.php' ) ),
				'plugin'      => '',
				'installed'   => true,
			);
		}

		foreach ( (array) wp_get_popular_importers() as $key => $popular ) {
			$id = (string) $popular['importer-id'];

			if ( isset( $importers[ $key ] ) || isset( $importers[ $id ] ) ) {
				continue;
			}

			$slug = (string) $popular['plugin-slug'];

			$importers[ $id ] = array(
				'id'          => $id,
				'name'        => wp_strip_all_tags( (string) $popular['name'] ),
				'description' => wp_strip_all_tags( (string) $popular['description'] ),
				'run_url'     => '',
				'plugin'      => current_user_can( 'install_plugins' ) ? $slug : '',
				// On disk but not active: activating it is what is missing, not installing.
				'installed'   => is_dir( WP_PLUGIN_DIR . '/' . $slug ),
			);
		}

		usort(
			$importers,
			function ( $a, $b ) {
				return strcasecmp( $a['name'], $b['name'] );
			}
		);

		return $importers;
	}


	/**
	 * Vite entry file.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_entry() {
		return 'entries/tools.ts';
	}


	/**
	 * Stylesheet used when the manifest names none.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_stylesheet() {
		return 'tools.css';
	}


	/**
	 * Mount element ID.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_mount_id() {
		return 'fd-tools-page';
	}
}
