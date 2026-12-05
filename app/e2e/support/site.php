<?php
/**
 * End-to-end fixtures of the WordPress screens (settings, taxonomies, themes…), run through WP-CLI:
 *
 *   wp eval-file wp-content/plugins/flexify-dashboard/app/e2e/support/site.php <command> [args]
 *
 * Commands:
 *   settings on    back up the options the settings screens change and add a field the way a plugin
 *                  would (a mu-plugin calling `add_settings_field()`)
 *   settings off   put the options back and remove the mu-plugin
 *   option <name>  print the stored value of an option
 *   post-url       print the address of the newest published post
 *   taxonomy on    register a taxonomy without a REST route (a mu-plugin), the way an older plugin would
 *   taxonomy off   delete the terms the specs created and remove the mu-plugin
 *   connectors on  register three connectors the way a plugin would (a mu-plugin): one with an API key,
 *                  one with an application password, one whose key is a constant
 *   connectors off delete what the specs stored and remove the mu-plugin
 *   content on     create a post with three versions and a post type of the specs' own with a trashed item
 *   content off    delete both
 *   post <id>      print whether a post exists, its content, status and whether it is sticky
 *   switch-theme <stylesheet>  put the site back on a theme
 *   theme on       install a theme of the specs' own beside the site's, not active: the themes and file
 *                  editor specs need a theme to activate, update and edit that is not the site's
 *   theme off      remove it, putting the site back on its own theme first if the specs left it active
 *   menus on       activate a classic theme of the specs' own and create the menu "E2E Main"
 *   menus off      put the site's theme back, remove that theme and the "E2E " menus
 *   menu-items <id>  print the items of a menu, in order, and the theme's locations
 *   file-clean <theme> [check]  remove the comment the file editor specs add to a theme's stylesheet (or only say whether it is there)
 *   privacy off    delete the personal data requests the specs opened
 *   transient <name>  print the value of a transient
 *   user-meta <id> <key>  print a meta value of a user
 *   user-meta-delete <id> <key>  delete a meta of a user
 *   term <taxonomy> <name>  print the id, parent and slug of a term, or zeros
 *
 * Kept apart from fixtures.php, which sets up the site and the store: these only matter to the
 * specs of the WordPress screens. Every command prints one JSON line.
 */

defined( 'ABSPATH' ) || exit;

const FLEXIFY_DASHBOARD_E2E_SITE_BACKUP = 'flexify_dashboard_e2e_site_backup';

/**
 * Print the answer as the last line, where the test helper looks for it.
 *
 * @param array $data Answer.
 */
function flexify_dashboard_e2e_site_out( array $data ): void {
	echo "\n" . wp_json_encode( $data ) . "\n";
}

/**
 * Options the settings specs change.
 *
 * @return string[]
 */
function flexify_dashboard_e2e_site_options(): array {
	return array(
		'blogname', 'blogdescription', 'posts_per_page', 'posts_per_rss', 'blog_public', 'date_format', 'start_of_week', 'new_admin_email', 'adminhash',
		'thread_comments', 'thread_comments_depth', 'default_comment_status', 'comment_max_links', 'thumbnail_size_w', 'thumbnail_crop',
		'permalink_structure', 'category_base', 'tag_base', 'wp_page_for_privacy_policy',
	);
}

/**
 * Back the options up and add the plugin field, or undo both.
 *
 * @param bool $on Whether the specs are about to run.
 */
function flexify_dashboard_e2e_site_settings( bool $on ): void {
	$file = trailingslashit( WPMU_PLUGIN_DIR ) . 'flexify-dashboard-e2e-site-settings.php';
	$backup = get_option( FLEXIFY_DASHBOARD_E2E_SITE_BACKUP );

	// Also on the way in: a run that crashed left its backup behind, and that is the real state.
	if ( is_array( $backup ) ) {
		// A privacy page the specs created is theirs to remove; one that was there before is not.
		$created = (int) get_option( 'wp_page_for_privacy_policy' );

		if ( $created && $created !== (int) ( $backup['wp_page_for_privacy_policy'] ?? 0 ) && 'draft' === get_post_status( $created ) ) {
			wp_delete_post( $created, true );
		}

		foreach ( $backup as $name => $value ) {
			if ( null === $value ) {
				delete_option( $name );
			} else {
				update_option( $name, $value );
			}
		}

		delete_option( FLEXIFY_DASHBOARD_E2E_SITE_BACKUP );

		// The permalink structure is back; the rules built for the one the specs set are not.
		flush_rewrite_rules();
	}

	if ( file_exists( $file ) ) {
		unlink( $file ); // phpcs:ignore WordPress.WP.AlternativeFunctions.unlink_unlink
	}

	if ( ! $on ) {
		return;
	}

	$backup = array();

	foreach ( flexify_dashboard_e2e_site_options() as $name ) {
		$value = get_option( $name, null );
		$backup[ $name ] = $value;
	}

	add_option( FLEXIFY_DASHBOARD_E2E_SITE_BACKUP, $backup, '', false );

	wp_mkdir_p( WPMU_PLUGIN_DIR );

	// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
	file_put_contents(
		$file,
		"<?php\n// Written by the Flexify Dashboard end-to-end tests; removed when they finish.\n" .
		"add_action( 'admin_init', function () {\n" .
		"\tadd_settings_field( 'fd_e2e_field', 'E2E plugin field', function () { echo '<input name=\"fd_e2e_field\">'; }, 'general' );\n" .
		"} );\n"
	);
}

/**
 * Register the test connectors, or remove them and the credentials the specs stored.
 *
 * None is an AI provider: WordPress checks an AI key with the provider before keeping it, and the
 * specs must not depend on somebody's account.
 *
 * @param bool $on Whether the specs are about to run.
 */
function flexify_dashboard_e2e_site_connectors( bool $on ): void {
	$file = trailingslashit( WPMU_PLUGIN_DIR ) . 'flexify-dashboard-e2e-connectors.php';

	delete_option( 'fd_e2e_service_api_key' );
	delete_option( 'fd_e2e_site_credentials' );

	if ( file_exists( $file ) ) {
		unlink( $file ); // phpcs:ignore WordPress.WP.AlternativeFunctions.unlink_unlink
	}

	if ( ! $on ) {
		return;
	}

	wp_mkdir_p( WPMU_PLUGIN_DIR );

	$code = <<<'PHP'
<?php
// Written by the Flexify Dashboard end-to-end tests; removed when they finish.
define( 'FD_E2E_FIXED_KEY', 'fixed-key-0000' );
add_action( 'wp_connectors_init', function ( $registry ) {
	$registry->register( 'fd-e2e-service', array(
		'name'           => 'E2E Service',
		'description'    => 'A service with an API key.',
		'type'           => 'e2e_service',
		'authentication' => array( 'method' => 'api_key', 'setting_name' => 'fd_e2e_service_api_key', 'credentials_url' => 'https://example.com/keys' ),
	) );
	$registry->register( 'fd-e2e-site', array(
		'name'           => 'E2E Site',
		'description'    => 'Another site, reached with an application password.',
		'type'           => 'e2e_service',
		'authentication' => array( 'method' => 'application_password', 'setting_name' => 'fd_e2e_site_credentials' ),
	) );
	$registry->register( 'fd-e2e-fixed', array(
		'name'           => 'E2E Fixed',
		'description'    => 'A service whose key is set in wp-config.php.',
		'type'           => 'e2e_service',
		'authentication' => array( 'method' => 'api_key', 'setting_name' => 'fd_e2e_fixed_api_key', 'constant_name' => 'FD_E2E_FIXED_KEY' ),
	) );
} );
PHP;

	file_put_contents( $file, $code . "
" ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
}

/**
 * Register the test taxonomy, or remove it and every term the specs created.
 *
 * @param bool $on Whether the specs are about to run.
 */
function flexify_dashboard_e2e_site_taxonomy( bool $on ): void {
	$file = trailingslashit( WPMU_PLUGIN_DIR ) . 'flexify-dashboard-e2e-taxonomy.php';

	// The taxonomy is only registered while the mu-plugin is loaded, which this process may predate.
	if ( ! taxonomy_exists( 'fd_e2e_genre' ) ) {
		register_taxonomy( 'fd_e2e_genre', 'post', array( 'show_ui' => true, 'show_in_rest' => false ) );
	}

	foreach ( array( 'category', 'post_tag', 'fd_e2e_genre' ) as $taxonomy ) {
		$terms = get_terms( array( 'taxonomy' => $taxonomy, 'hide_empty' => false, 'search' => 'E2E ' ) );

		foreach ( is_array( $terms ) ? $terms : array() as $term ) {
			if ( str_starts_with( $term->name, 'E2E ' ) ) {
				wp_delete_term( $term->term_id, $taxonomy );
			}
		}
	}

	if ( file_exists( $file ) ) {
		unlink( $file ); // phpcs:ignore WordPress.WP.AlternativeFunctions.unlink_unlink
	}

	if ( ! $on ) {
		return;
	}

	wp_mkdir_p( WPMU_PLUGIN_DIR );

	$code = <<<'PHP'
<?php
// Written by the Flexify Dashboard end-to-end tests; removed when they finish.
add_action( 'init', function () {
	register_taxonomy( 'fd_e2e_genre', 'post', array( 'labels' => array( 'name' => 'Genres', 'singular_name' => 'Genre', 'add_new_item' => 'Add Genre' ), 'show_ui' => true, 'show_in_rest' => false, 'hierarchical' => false ) );
} );
add_action( 'category_edit_form_fields', function () { echo '<tr><td>E2E field</td></tr>'; } );
PHP;

	file_put_contents( $file, $code . "\n" ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents

	$parent = wp_insert_term( 'E2E Parent', 'category' );

	if ( ! is_wp_error( $parent ) ) {
		wp_insert_term( 'E2E Child', 'category', array( 'parent' => $parent['term_id'] ) );
	}
}

/**
 * A post with three saved versions and a post type of the specs' own with one item in its trash
 * (so emptying a trash never touches the site's real content), or their removal.
 *
 * @param bool $on Whether the specs are about to run.
 * @return array Ids of what was created.
 */
function flexify_dashboard_e2e_site_content( bool $on ): array {
	$file = trailingslashit( WPMU_PLUGIN_DIR ) . 'flexify-dashboard-e2e-content.php';

	if ( ! post_type_exists( 'fd_e2e_note' ) ) {
		register_post_type( 'fd_e2e_note', array( 'public' => false, 'show_ui' => true, 'show_in_rest' => true, 'rest_base' => 'fd_e2e_notes' ) );
	}

	$old = get_posts( array( 'post_type' => array( 'post', 'fd_e2e_note' ), 'post_status' => 'any, trash', 'numberposts' => -1, 's' => 'E2E content' ) );

	foreach ( $old as $post ) {
		if ( str_starts_with( $post->post_title, 'E2E content' ) ) {
			unstick_post( $post->ID );
			wp_delete_post( $post->ID, true );
		}
	}

	if ( file_exists( $file ) ) {
		unlink( $file ); // phpcs:ignore WordPress.WP.AlternativeFunctions.unlink_unlink
	}

	if ( ! $on ) {
		return array();
	}

	$code = <<<'PHP'
<?php
// Written by the Flexify Dashboard end-to-end tests; removed when they finish.
add_action( 'init', function () {
	register_post_type( 'fd_e2e_note', array( 'labels' => array( 'name' => 'E2E Notes', 'singular_name' => 'E2E Note' ), 'public' => false, 'show_ui' => true, 'show_in_rest' => true, 'rest_base' => 'fd_e2e_notes', 'supports' => array( 'title', 'editor' ) ) );
} );
PHP;

	wp_mkdir_p( WPMU_PLUGIN_DIR );
	file_put_contents( $file, $code . "\n" ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents

	$post_id = wp_insert_post( array( 'post_title' => 'E2E content revised', 'post_content' => 'First version', 'post_status' => 'publish' ) );
	wp_update_post( array( 'ID' => $post_id, 'post_content' => 'Second version' ) );
	wp_update_post( array( 'ID' => $post_id, 'post_content' => 'Third version' ) );

	$note_id = wp_insert_post( array( 'post_type' => 'fd_e2e_note', 'post_title' => 'E2E content trashed note', 'post_status' => 'publish' ) );
	wp_trash_post( $note_id );

	$revisions = array_values( wp_get_post_revisions( $post_id ) );

	return array(
		'post'     => $post_id,
		'note'     => $note_id,
		'revision' => $revisions ? $revisions[ count( $revisions ) - 1 ]->ID : 0,
	);
}

/**
 * A classic theme of the specs' own (the navigation menus screen only exists for one), active while
 * they run, or its removal with the menus the specs created.
 *
 * @param bool $on Whether the specs are about to run.
 * @return array The theme that was active before.
 */
function flexify_dashboard_e2e_site_menus( bool $on ): array {
	$slug = 'fd-e2e-classic';
	$dir = trailingslashit( get_theme_root() ) . $slug;
	$previous = (string) get_option( 'flexify_dashboard_e2e_previous_theme', '' );

	foreach ( wp_get_nav_menus() as $menu ) {
		if ( str_starts_with( $menu->name, 'E2E ' ) ) {
			wp_delete_nav_menu( $menu->term_id );
		}
	}

	// Back to the site's own theme before the specs' theme is removed from under it.
	if ( get_stylesheet() === $slug && '' !== $previous && wp_get_theme( $previous )->exists() ) {
		switch_theme( $previous );
	}

	delete_option( 'flexify_dashboard_e2e_previous_theme' );

	if ( is_dir( $dir ) ) {
		foreach ( array( 'style.css', 'index.php', 'functions.php' ) as $file ) {
			if ( file_exists( "{$dir}/{$file}" ) ) {
				unlink( "{$dir}/{$file}" ); // phpcs:ignore WordPress.WP.AlternativeFunctions.unlink_unlink
			}
		}

		rmdir( $dir ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_rmdir
	}

	wp_clean_themes_cache();

	if ( ! $on ) {
		return array( 'theme' => get_stylesheet() );
	}

	wp_mkdir_p( $dir );

	// phpcs:disable WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
	file_put_contents( "{$dir}/style.css", "/*\nTheme Name: FD E2E Classic\nDescription: Written by the Flexify Dashboard end-to-end tests; removed when they finish.\nVersion: 1.0\n*/\n" );
	file_put_contents( "{$dir}/index.php", "<?php\nwp_head();\nwp_nav_menu( array( 'theme_location' => 'primary', 'fallback_cb' => false ) );\nwp_footer();\n" );
	file_put_contents( "{$dir}/functions.php", "<?php\nadd_action( 'after_setup_theme', function () {\n\tregister_nav_menus( array( 'primary' => 'Primary menu' ) );\n} );\n" );
	// phpcs:enable

	wp_clean_themes_cache();
	update_option( 'flexify_dashboard_e2e_previous_theme', get_stylesheet(), false );
	switch_theme( $slug );

	$menu_id = wp_create_nav_menu( 'E2E Main' );

	if ( ! is_wp_error( $menu_id ) ) {
		foreach ( array( 'E2E Home', 'E2E About', 'E2E Contact' ) as $position => $title ) {
			wp_update_nav_menu_item( $menu_id, 0, array( 'menu-item-title' => $title, 'menu-item-url' => home_url( '/#' . sanitize_title( $title ) ), 'menu-item-status' => 'publish', 'menu-item-type' => 'custom', 'menu-item-position' => $position + 1 ) );
		}
	}

	return array( 'theme' => $slug, 'menu' => is_wp_error( $menu_id ) ? 0 : $menu_id );
}

/** Folder name of the spare theme the themes and file editor specs work on. */
const FLEXIFY_DASHBOARD_E2E_SPARE_THEME = 'fd-e2e-spare';

/**
 * Install the spare theme, or remove it.
 *
 * The specs used to borrow a second default theme, and failed on every site that had deleted them.
 * A theme of their own is there whatever the site has, and nothing of the site is edited.
 *
 * @param bool $on Whether the specs are about to run.
 * @return array The spare theme's stylesheet, and the theme the site is on.
 */
function flexify_dashboard_e2e_site_theme( bool $on ): array {
	$slug = FLEXIFY_DASHBOARD_E2E_SPARE_THEME;
	$dir = trailingslashit( get_theme_root() ) . $slug;
	$option = 'flexify_dashboard_e2e_spare_previous_theme';
	$previous = (string) get_option( $option, '' );

	if ( get_stylesheet() === $slug && '' !== $previous && wp_get_theme( $previous )->exists() ) {
		switch_theme( $previous );
	}

	delete_option( $option );
	update_site_option( 'auto_update_themes', array_values( array_diff( (array) get_site_option( 'auto_update_themes', array() ), array( $slug ) ) ) );

	if ( is_dir( $dir ) ) {
		foreach ( array( 'style.css', 'index.php' ) as $file ) {
			if ( file_exists( "{$dir}/{$file}" ) ) {
				unlink( "{$dir}/{$file}" ); // phpcs:ignore WordPress.WP.AlternativeFunctions.unlink_unlink
			}
		}

		rmdir( $dir ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_rmdir
	}

	wp_clean_themes_cache();

	if ( $on ) {
		wp_mkdir_p( $dir );

		// phpcs:disable WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
		file_put_contents( "{$dir}/style.css", "/*\nTheme Name: FD E2E Spare\nDescription: Written by the Flexify Dashboard end-to-end tests; removed when they finish.\nVersion: 1.0\n*/\n" );
		file_put_contents( "{$dir}/index.php", "<?php\nwp_head();\nwp_footer();\n" );
		// phpcs:enable

		wp_clean_themes_cache();
		update_option( $option, get_stylesheet(), false );
	}

	return array( 'theme' => $on ? $slug : '', 'active' => get_stylesheet() );
}

$flexify_dashboard_e2e_site_command = $args[0] ?? '';

switch ( $flexify_dashboard_e2e_site_command ) {
	case 'settings':
		flexify_dashboard_e2e_site_settings( 'on' === ( $args[1] ?? '' ) );
		flexify_dashboard_e2e_site_out( array( 'ok' => true ) );
		break;

	case 'option':
		flexify_dashboard_e2e_site_out( array( 'value' => get_option( sanitize_key( $args[1] ?? '' ) ) ) );
		break;

	case 'taxonomy':
		flexify_dashboard_e2e_site_taxonomy( 'on' === ( $args[1] ?? '' ) );
		flexify_dashboard_e2e_site_out( array( 'ok' => true ) );
		break;

	case 'connectors':
		flexify_dashboard_e2e_site_connectors( 'on' === ( $args[1] ?? '' ) );
		flexify_dashboard_e2e_site_out( array( 'ok' => true ) );
		break;

	case 'term':
		$found = get_term_by( 'name', (string) ( $args[2] ?? '' ), sanitize_key( $args[1] ?? '' ) );
		flexify_dashboard_e2e_site_out( array( 'id' => $found ? $found->term_id : 0, 'parent' => $found ? (int) $found->parent : 0, 'slug' => $found ? $found->slug : '' ) );
		break;

	case 'content':
		flexify_dashboard_e2e_site_out( array( 'ok' => true ) + flexify_dashboard_e2e_site_content( 'on' === ( $args[1] ?? '' ) ) );
		break;

	case 'post':
		$found = get_post( absint( $args[1] ?? 0 ) );
		flexify_dashboard_e2e_site_out( array( 'exists' => (bool) $found, 'content' => $found ? $found->post_content : '', 'status' => $found ? $found->post_status : '', 'sticky' => $found ? is_sticky( $found->ID ) : false ) );
		break;

	case 'user-meta':
		flexify_dashboard_e2e_site_out( array( 'value' => get_user_meta( absint( $args[1] ?? 0 ), sanitize_key( $args[2] ?? '' ), true ) ) );
		break;

	case 'user-meta-delete':
		flexify_dashboard_e2e_site_out( array( 'deleted' => delete_user_meta( absint( $args[1] ?? 0 ), sanitize_key( $args[2] ?? '' ) ) ) );
		break;

	case 'switch-theme':
		$theme = wp_get_theme( sanitize_text_field( $args[1] ?? '' ) );

		if ( $theme->exists() && get_stylesheet() !== $theme->get_stylesheet() ) {
			switch_theme( $theme->get_stylesheet() );
		}

		// Automatic updates the specs turned on do not outlive them.
		update_site_option( 'auto_update_themes', array_values( array_diff( (array) get_site_option( 'auto_update_themes', array() ), array( 'twentytwentythree', 'twentytwentyfour', FLEXIFY_DASHBOARD_E2E_SPARE_THEME ) ) ) );
		flexify_dashboard_e2e_site_out( array( 'stylesheet' => get_stylesheet() ) );
		break;

	case 'theme':
		flexify_dashboard_e2e_site_out( flexify_dashboard_e2e_site_theme( 'on' === ( $args[1] ?? '' ) ) );
		break;

	case 'transient':
		flexify_dashboard_e2e_site_out( array( 'value' => get_transient( sanitize_text_field( $args[1] ?? '' ) ) ) );
		break;

	case 'privacy':
		// The requests of the specs' own address, whatever state they were left in.
		foreach ( get_posts( array( 'post_type' => 'user_request', 'post_status' => 'any', 'numberposts' => -1, 's' => 'fd-privacy-e2e@example.test' ) ) as $request ) {
			wp_delete_post( $request->ID, true );
		}

		flexify_dashboard_e2e_site_out( array( 'ok' => true ) );
		break;

	case 'menus':
		flexify_dashboard_e2e_site_out( array( 'ok' => true ) + flexify_dashboard_e2e_site_menus( 'on' === ( $args[1] ?? '' ) ) );
		break;

	case 'menu-items':
		$menu_items = wp_get_nav_menu_items( absint( $args[1] ?? 0 ) );
		$by_id = array();

		foreach ( is_array( $menu_items ) ? $menu_items : array() as $menu_item ) {
			$by_id[ $menu_item->ID ] = $menu_item->title;
		}

		// "Parent > Child" for an item under another, in menu order.
		flexify_dashboard_e2e_site_out(
			array(
				'items' => array_map(
					function ( $menu_item ) use ( $by_id ) {
						$parent = (int) $menu_item->menu_item_parent;

						return ( $parent && isset( $by_id[ $parent ] ) ? $by_id[ $parent ] . ' > ' : '' ) . $menu_item->title;
					},
					is_array( $menu_items ) ? $menu_items : array()
				),
				'locations' => get_nav_menu_locations(),
			)
		);
		break;

	case 'file-clean':
		// Only a theme the specs name, looked up among the installed ones.
		$installed = wp_get_themes();
		$stylesheet = sanitize_key( $args[1] ?? '' );
		$marked = false;

		if ( isset( $installed[ $stylesheet ] ) && in_array( $stylesheet, array( 'twentytwentythree', 'twentytwentyfour', FLEXIFY_DASHBOARD_E2E_SPARE_THEME ), true ) ) {
			$path = $installed[ $stylesheet ]->get_stylesheet_directory() . '/style.css';
			$css = (string) file_get_contents( $path ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
			$marked = str_contains( $css, '/* fd-e2e-file-editor */' );

			if ( $marked && 'check' !== ( $args[2] ?? '' ) ) {
				// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
				file_put_contents( $path, rtrim( str_replace( '/* fd-e2e-file-editor */', '', $css ) ) . "\n" );
			}
		}

		flexify_dashboard_e2e_site_out( array( 'marked' => $marked ) );
		break;

	case 'post-url':
		$posts = get_posts( array( 'numberposts' => 1, 'post_status' => 'publish' ) );
		flexify_dashboard_e2e_site_out( array( 'url' => $posts ? get_permalink( $posts[0] ) : '' ) );
		break;

	default:
		WP_CLI::error( 'Unknown command: ' . $flexify_dashboard_e2e_site_command );
}
