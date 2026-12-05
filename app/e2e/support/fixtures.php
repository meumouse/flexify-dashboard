<?php

/**
 * Fixtures of the end-to-end tests, run through WP-CLI by e2e/support/wp.ts:
 *
 *   wp eval-file app/e2e/support/fixtures.php setup
 *   wp eval-file app/e2e/support/fixtures.php woo on|off
 *   wp eval-file app/e2e/support/fixtures.php woo-data on|off
 *   wp eval-file app/e2e/support/fixtures.php teardown
 *
 * `setup` backs up every `flexify_dashboard*` option and the WooCommerce activation state, both
 * restored by `teardown`, and creates an administrator whose login cookies it prints: the tests
 * never type a password and never touch a real account. Each command prints one JSON line, the
 * last line starting with `{`, which is what wp.ts reads.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Tests
 */

defined( 'ABSPATH' ) || exit;

require_once ABSPATH . 'wp-admin/includes/user.php';
require_once ABSPATH . 'wp-admin/includes/plugin.php';

const FLEXIFY_DASHBOARD_E2E_LOGIN   = 'fd_e2e_admin';
const FLEXIFY_DASHBOARD_E2E_BACKUP  = 'flexify_e2e_backup';
const FLEXIFY_DASHBOARD_E2E_WOO     = 'woocommerce/woocommerce.php';

/**
 * Print the answer of a command.
 *
 * @param array $data Data.
 * @return void
 */
function flexify_dashboard_e2e_out( array $data ): void {
	echo "\n" . wp_json_encode( $data ) . "\n";
}

/**
 * Names of the plugin options, which the tests may change and teardown puts back.
 *
 * @return string[]
 */
function flexify_dashboard_e2e_option_names(): array {
	global $wpdb;

	// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- test fixture, one read.
	return $wpdb->get_col( $wpdb->prepare( "SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s", $wpdb->esc_like( 'flexify_dashboard' ) . '%' ) );
}

/**
 * Delete the test administrator left by a previous run, sessions included, and the menus and notices
 * it wrote. `wp_delete_user()` deletes a user's posts only of types that support an author, which
 * these two do not: a spec that failed before its own clean-up would leave them on the site, and the
 * next run would find them by name.
 *
 * @return void
 */
function flexify_dashboard_e2e_delete_user(): void {
	$user = get_user_by( 'login', FLEXIFY_DASHBOARD_E2E_LOGIN );

	if ( ! $user ) {
		return;
	}

	$leftovers = get_posts(
		array(
			'post_type'      => array( 'flexify-dash-menu', 'flexify_dash_notice' ),
			'post_status'    => 'any',
			'author'         => $user->ID,
			'fields'         => 'ids',
			'posts_per_page' => -1,
		)
	);

	foreach ( $leftovers as $post_id ) {
		wp_delete_post( (int) $post_id, true );
	}

	WP_Session_Tokens::get_instance( $user->ID )->destroy_all();
	wp_delete_user( $user->ID );
}

/**
 * Turn WooCommerce on or off. The suite runs once with it and once without it, because the panel
 * must work for a site that has no store.
 *
 * @param bool $on Whether WooCommerce should be active.
 * @return bool Whether it is active afterwards.
 */
function flexify_dashboard_e2e_woo( bool $on ): bool {
	if ( $on && ! is_plugin_active( FLEXIFY_DASHBOARD_E2E_WOO ) ) {
		activate_plugin( FLEXIFY_DASHBOARD_E2E_WOO, '', false, true );
	}

	if ( ! $on && is_plugin_active( FLEXIFY_DASHBOARD_E2E_WOO ) ) {
		deactivate_plugins( FLEXIFY_DASHBOARD_E2E_WOO, true );
	}

	return is_plugin_active( FLEXIFY_DASHBOARD_E2E_WOO );
}

/**
 * Login cookies for a user, as the browser would hold them after signing in.
 *
 * The auth cookie is scoped to `/` instead of `/wp-admin`: the browser then also sends it to
 * admin-ajax and the REST API, which is what a signed-in session does anyway.
 *
 * @param int $user_id User.
 * @return array[]
 */
function flexify_dashboard_e2e_cookies( int $user_id ): array {
	$expiration = time() + DAY_IN_SECONDS;
	$token      = WP_Session_Tokens::get_instance( $user_id )->create( $expiration );
	$secure     = 'https' === wp_parse_url( home_url(), PHP_URL_SCHEME );
	$auth_name  = $secure ? SECURE_AUTH_COOKIE : AUTH_COOKIE;
	$scheme     = $secure ? 'secure_auth' : 'auth';

	return array(
		array(
			'name'    => $auth_name,
			'value'   => wp_generate_auth_cookie( $user_id, $expiration, $scheme, $token ),
			'path'    => '/',
			'expires' => $expiration,
		),
		array(
			'name'    => LOGGED_IN_COOKIE,
			'value'   => wp_generate_auth_cookie( $user_id, $expiration, 'logged_in', $token ),
			'path'    => '/',
			'expires' => $expiration,
		),
	);
}

/**
 * Install or remove a must-use plugin that registers declarative dashboard widgets, the way a sibling
 * plugin would: one that reads the plugin's own server-health route, and one tied to a plugin that is
 * not active, which the registry must leave out.
 *
 * @param bool $on Whether the widgets should be registered.
 * @return bool Whether the must-use plugin is in place afterwards.
 */
function flexify_dashboard_e2e_widgets( bool $on ): bool {
	$file = trailingslashit( WPMU_PLUGIN_DIR ) . 'flexify-dashboard-e2e-widgets.php';

	if ( ! $on ) {
		if ( file_exists( $file ) ) {
			wp_delete_file( $file );
		}

		return false;
	}

	wp_mkdir_p( WPMU_PLUGIN_DIR );

	$code = <<<'PHP'
<?php
// Written by the Flexify Dashboard end-to-end tests and removed by their teardown.
add_filter( 'flexify_dashboard/widgets', function ( array $widgets ) {
	$widgets[] = array(
		'id'         => 'e2e-server-facts',
		'title'      => 'E2E server facts',
		'category'   => 'overview',
		'width'      => 4,
		'capability' => 'manage_options',
		'source'     => array( 'namespace' => 'flexify-dashboard/v1', 'route' => 'server-health' ),
		'renderer'   => 'facts',
		'fields'     => array( 'items' => array( array( 'label' => 'PHP version', 'path' => 'php.version' ), array( 'label' => 'Plugin updates', 'path' => 'plugins.updates_available', 'format' => 'number' ) ) ),
		'link'       => array( 'label' => 'Site Health', 'url' => admin_url( 'site-health.php' ) ),
	);
	$widgets[] = array(
		'id'       => 'e2e-inactive-plugin',
		'title'    => 'E2E inactive plugin',
		'plugin'   => 'not-installed/not-installed.php',
		'source'   => array( 'namespace' => 'wp/v2', 'route' => 'posts' ),
		'renderer' => 'list',
		'fields'   => array( 'items' => '', 'title' => 'title.rendered' ),
	);

	return $widgets;
} );
PHP;

	file_put_contents( $file, $code ); // phpcs:ignore WordPress.WP.AlternativeFunctions -- test fixture.

	return file_exists( $file );
}

/**
 * Install or remove a must-use plugin that stands in for the MeuMouse sibling plugins, so every built-in
 * integration widget (`Widgets\Integrations`) can be tried without installing nine plugins:
 *
 * - the plugin each widget names is reported active (`option_active_plugins`; WordPress skips loading
 *   a file that is not there);
 * - an administrator is given the capability each widget asks for;
 * - each widget's route answers with no data, so the widget draws its empty state, not an error.
 *
 * The list is read on `init`, after the translations may load (the definitions are translated).
 *
 * @param bool $on Whether the stand-ins should be in place.
 * @return bool Whether the must-use plugin is in place afterwards.
 */
function flexify_dashboard_e2e_integrations( bool $on ): bool {
	$file = trailingslashit( WPMU_PLUGIN_DIR ) . 'flexify-dashboard-e2e-integrations.php';

	if ( ! $on ) {
		if ( file_exists( $file ) ) {
			wp_delete_file( $file );
		}

		return false;
	}

	wp_mkdir_p( WPMU_PLUGIN_DIR );

	$code = <<<'PHP'
<?php
// Written by the Flexify Dashboard end-to-end tests and removed by their teardown.
add_action( 'init', function () {
	if ( ! class_exists( '\MeuMouse\Flexify_Dashboard\Widgets\Integrations' ) ) {
		return;
	}

	$widgets      = \MeuMouse\Flexify_Dashboard\Widgets\Integrations::widgets();
	$plugins      = array_values( array_unique( array_filter( array_column( $widgets, 'plugin' ) ) ) );
	$capabilities = array_values( array_unique( array_filter( array_column( $widgets, 'capability' ) ) ) );

	add_filter( 'option_active_plugins', function ( $active ) use ( $plugins ) {
		return array_values( array_unique( array_merge( (array) $active, $plugins ) ) );
	} );

	add_filter( 'user_has_cap', function ( $allcaps ) use ( $capabilities ) {
		return empty( $allcaps['manage_options'] ) ? $allcaps : array_merge( $allcaps, array_fill_keys( $capabilities, true ) );
	} );

	add_action( 'rest_api_init', function () use ( $widgets ) {
		foreach ( $widgets as $widget ) {
			register_rest_route( $widget['source']['namespace'], '/' . $widget['source']['route'], array(
				'methods'             => 'GET',
				'callback'            => '__return_empty_array',
				'permission_callback' => 'is_user_logged_in',
			) );
		}
	} );
}, 0 );
PHP;

	file_put_contents( $file, $code ); // phpcs:ignore WordPress.WP.AlternativeFunctions -- test fixture.

	return file_exists( $file );
}

/**
 * Which built-in integration widgets the registry lets through for the test administrator.
 *
 * @return array `defined`: ids of every built-in definition; `shown`: ids the registry accepted.
 */
function flexify_dashboard_e2e_integrations_check(): array {
	$user = get_user_by( 'login', FLEXIFY_DASHBOARD_E2E_LOGIN );

	if ( $user ) {
		wp_set_current_user( $user->ID );
	}

	$defined = array_column( \MeuMouse\Flexify_Dashboard\Widgets\Integrations::widgets(), 'id' );
	$shown   = array_column( \MeuMouse\Flexify_Dashboard\Widgets\Registry::get_widgets(), 'id' );

	return array(
		'defined' => $defined,
		'shown'   => array_values( array_intersect( $shown, $defined ) ),
	);
}

/**
 * Delete what the content specs (posts, media, comments) created: every post, page or attachment whose
 * title starts with "E2E " or whose file name starts with "e2e-", and every comment written as E2E.
 * Copies and renames made by the tests keep the prefix, so they go too.
 *
 * @return void
 */
function flexify_dashboard_e2e_delete_content(): void {
	global $wpdb;

	// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- test fixture, one read.
	$ids = $wpdb->get_col(
		$wpdb->prepare(
			"SELECT ID FROM {$wpdb->posts} WHERE post_type IN ( 'post', 'page', 'attachment' ) AND ( post_title LIKE %s OR post_title LIKE %s OR post_name LIKE %s )",
			'E2E %',
			'e2e-%',
			'e2e-%'
		)
	);

	foreach ( array_map( 'intval', $ids ) as $id ) {
		if ( 'attachment' === get_post_type( $id ) ) {
			wp_delete_attachment( $id, true );
		} else {
			wp_delete_post( $id, true );
		}
	}

	// The tag the post editor spec creates by typing its name.
	$tag = get_term_by( 'slug', 'e2e-editor', 'post_tag' );

	if ( $tag ) {
		wp_delete_term( $tag->term_id, 'post_tag' );
	}

	// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- test fixture, one read.
	$comments = $wpdb->get_col( $wpdb->prepare( "SELECT comment_ID FROM {$wpdb->comments} WHERE comment_author LIKE %s OR comment_content LIKE %s", 'E2E%', 'E2E%' ) );

	foreach ( array_map( 'intval', $comments ) as $id ) {
		wp_delete_comment( $id, true );
	}
}

/**
 * Turn the plugin's media and comments screens on (they are opt-in) and its posts list too, or put
 * the three settings back as they were. The previous values are kept apart from the teardown backup,
 * so the other specs see the site as they expect between the content specs.
 *
 * @param bool $on Whether the screens should be on.
 * @return void
 */
function flexify_dashboard_e2e_content_screens( bool $on ): void {
	// The media spec turns image conversion on through the settings screen; `off` puts it back too.
	$keys     = array( 'use_modern_media_page', 'use_modern_comments_page', 'use_classic_post_tables', 'use_modern_post_editor', 'image_conversion_format' );
	$settings = (array) get_option( 'flexify_dashboard_settings', array() );
	$saved    = get_option( 'flexify_e2e_content_settings' );

	if ( $on ) {
		if ( ! is_array( $saved ) ) {
			add_option( 'flexify_e2e_content_settings', array_intersect_key( $settings, array_flip( $keys ) ), '', false );
		}

		$settings = array_merge( $settings, array( 'use_modern_media_page' => true, 'use_modern_comments_page' => true, 'use_classic_post_tables' => false, 'use_modern_post_editor' => true ) );
	} elseif ( is_array( $saved ) ) {
		$settings = array_merge( array_diff_key( $settings, array_flip( $keys ) ), $saved );
		delete_option( 'flexify_e2e_content_settings' );
	} else {
		return;
	}

	update_option( 'flexify_dashboard_settings', $settings );
}

/**
 * Create the content the posts, media and comments specs work on, after deleting what an earlier run
 * may have left: a published post, a draft, a post written with blocks, a post scheduled two days ahead, a comment awaiting
 * moderation on the published post, and an image in the library.
 *
 * @return array What was created: ids, and the day of the scheduled post (`Y-m-d`).
 */
function flexify_dashboard_e2e_content(): array {
	require_once ABSPATH . 'wp-admin/includes/image.php';

	flexify_dashboard_e2e_delete_content();

	$author    = get_user_by( 'login', FLEXIFY_DASHBOARD_E2E_LOGIN );
	$author_id = $author ? $author->ID : 0;
	$scheduled = new DateTimeImmutable( '+2 days 10:00', wp_timezone() );

	$published = wp_insert_post( array( 'post_title' => 'E2E Published post', 'post_status' => 'publish', 'post_author' => $author_id, 'post_content' => 'E2E content.' ) );
	$draft     = wp_insert_post( array( 'post_title' => 'E2E Draft post', 'post_status' => 'draft', 'post_author' => $author_id ) );
	$blocks    = wp_insert_post( array( 'post_title' => 'E2E Block post', 'post_status' => 'draft', 'post_author' => $author_id, 'post_content' => "<!-- wp:paragraph -->\n<p>E2E block.</p>\n<!-- /wp:paragraph -->" ) );
	$future    = wp_insert_post(
		array(
			'post_title'    => 'E2E Scheduled post',
			'post_status'   => 'future',
			'post_author'   => $author_id,
			'post_date'     => $scheduled->format( 'Y-m-d H:i:s' ),
			'post_date_gmt' => get_gmt_from_date( $scheduled->format( 'Y-m-d H:i:s' ) ),
		)
	);

	$comment = wp_insert_comment(
		array(
			'comment_post_ID'      => $published,
			'comment_author'       => 'E2E Visitor',
			'comment_author_email' => 'e2e-visitor@example.test',
			'comment_content'      => 'E2E pending comment',
			'comment_approved'     => '0',
		)
	);

	// A small striped PNG, drawn here so the fixture needs no file of its own. Without GD, a one-pixel
	// PNG does: the specs only need an image in the library.
	if ( function_exists( 'imagecreatetruecolor' ) ) {
		$image = imagecreatetruecolor( 120, 80 );

		imagefilledrectangle( $image, 0, 0, 119, 79, imagecolorallocate( $image, 0, 138, 255 ) );
		imagefilledrectangle( $image, 0, 40, 119, 79, imagecolorallocate( $image, 18, 183, 106 ) );
		ob_start();
		imagepng( $image );
		$bytes = (string) ob_get_clean();
	} else {
		// phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions -- a fixed test image.
		$bytes = base64_decode( 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=' );
	}

	$upload     = wp_upload_bits( 'e2e-image.png', null, $bytes );
	$attachment = 0;

	if ( empty( $upload['error'] ) ) {
		$attachment = wp_insert_attachment(
			array(
				'post_title'     => 'E2E Image',
				'post_mime_type' => 'image/png',
				'post_status'    => 'inherit',
				'post_author'    => $author_id,
			),
			$upload['file']
		);

		wp_update_attachment_metadata( $attachment, wp_generate_attachment_metadata( $attachment, $upload['file'] ) );
	}

	return array(
		'published' => $published,
		'draft'     => $draft,
		'blocks'    => $blocks,
		'scheduled' => $future,
		'day'       => $scheduled->format( 'Y-m-d' ),
		'comment'   => $comment,
		'image'     => $attachment,
	);
}

/** Settings the administration screens need on, and the option that remembers what they were. */
const FLEXIFY_DASHBOARD_E2E_ADMIN_SETTINGS = array( 'use_modern_users_page', 'use_modern_plugin_page', 'enable_role_editor', 'enable_database_explorer', 'enable_activity_logger' );
const FLEXIFY_DASHBOARD_E2E_ADMIN_SAVED    = 'flexify_e2e_admin_settings';
const FLEXIFY_DASHBOARD_E2E_SAMPLE_PLUGIN  = 'flexify-dashboard-e2e-sample/flexify-dashboard-e2e-sample.php';
/** Requires the sample plugin, and is never switched on: its card shows a requirement that is not met. */
const FLEXIFY_DASHBOARD_E2E_DEPENDENT_PLUGIN = 'flexify-dashboard-e2e-dependent/flexify-dashboard-e2e-dependent.php';

/**
 * Delete what the administration specs (users, roles, plugins, database, activity log, notices)
 * created: users whose login starts with `fd_e2e_` (but not the test administrator), roles whose slug
 * starts with `e2e_`, the sample plugin, the activity entries of type `e2e`, and notices titled "E2E …".
 *
 * @return void
 */
function flexify_dashboard_e2e_delete_admin_data(): void {
	global $wpdb;

	$admin = get_user_by( 'login', FLEXIFY_DASHBOARD_E2E_LOGIN );

	foreach ( get_users( array( 'search' => 'fd_e2e_*', 'search_columns' => array( 'user_login' ), 'fields' => array( 'ID', 'user_login' ) ) ) as $user ) {
		if ( FLEXIFY_DASHBOARD_E2E_LOGIN !== $user->user_login ) {
			wp_delete_user( (int) $user->ID, $admin ? $admin->ID : null );
		}
	}

	foreach ( array_keys( wp_roles()->roles ) as $slug ) {
		if ( 0 === strpos( $slug, 'e2e_' ) ) {
			remove_role( $slug );
		}
	}

	if ( is_plugin_active( FLEXIFY_DASHBOARD_E2E_SAMPLE_PLUGIN ) ) {
		deactivate_plugins( FLEXIFY_DASHBOARD_E2E_SAMPLE_PLUGIN, true );
	}

	foreach ( array( FLEXIFY_DASHBOARD_E2E_SAMPLE_PLUGIN, FLEXIFY_DASHBOARD_E2E_DEPENDENT_PLUGIN ) as $plugin ) {
		$folder = trailingslashit( WP_PLUGIN_DIR ) . dirname( $plugin );

		if ( is_dir( $folder ) ) {
			wp_delete_file( trailingslashit( WP_PLUGIN_DIR ) . $plugin );
			rmdir( $folder ); // phpcs:ignore WordPress.WP.AlternativeFunctions -- test fixture, an emptied folder.
		}
	}

	$table = $wpdb->prefix . \MeuMouse\Flexify_Dashboard\Activity\ActivityDatabase::TABLE_SUFFIX;

	// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- test fixture, the plugin's own table.
	if ( $table === $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $table ) ) ) {
		$wpdb->delete( $table, array( 'object_type' => 'e2e' ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery -- test fixture.
	}

	foreach ( get_posts( array( 'post_type' => 'flexify-dashboard-notices', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids' ) ) as $notice ) {
		if ( 0 === strpos( (string) get_the_title( $notice ), 'E2E ' ) ) {
			wp_delete_post( (int) $notice, true );
		}
	}
}

/**
 * Turn on the administration screens and give them something to show, after deleting what an earlier
 * run may have left: a subscriber, an inactive sample plugin (the plugins spec switches it, never
 * WooCommerce or this plugin) and an entry in the activity log. `off` deletes it all and puts the
 * settings back as they were.
 *
 * @param bool $on Whether to set up or clean up.
 * @return array What was created.
 */
function flexify_dashboard_e2e_admin( bool $on ): array {
	global $wpdb;

	flexify_dashboard_e2e_delete_admin_data();

	$settings = get_option( 'flexify_dashboard_settings', array() );
	$settings = is_array( $settings ) ? $settings : array();
	$saved    = get_option( FLEXIFY_DASHBOARD_E2E_ADMIN_SAVED );

	if ( ! $on ) {
		if ( is_array( $saved ) ) {
			update_option( 'flexify_dashboard_settings', array_merge( $settings, $saved ) );
			delete_option( FLEXIFY_DASHBOARD_E2E_ADMIN_SAVED );
		}

		return array( 'ok' => true );
	}

	if ( ! is_array( $saved ) ) {
		$saved = array();

		foreach ( FLEXIFY_DASHBOARD_E2E_ADMIN_SETTINGS as $key ) {
			$saved[ $key ] = $settings[ $key ] ?? false;
		}

		add_option( FLEXIFY_DASHBOARD_E2E_ADMIN_SAVED, $saved, '', false );
	}

	foreach ( FLEXIFY_DASHBOARD_E2E_ADMIN_SETTINGS as $key ) {
		$settings[ $key ] = true;
	}

	update_option( 'flexify_dashboard_settings', $settings );
	\MeuMouse\Flexify_Dashboard\Options\Settings::clear_cache();
	\MeuMouse\Flexify_Dashboard\Activity\ActivityDatabase::toggle_activity_logger( true );

	$member = wp_insert_user(
		array(
			'user_login'   => 'fd_e2e_member',
			'user_pass'    => wp_generate_password( 32 ),
			'user_email'   => 'fd_e2e_member@example.test',
			'display_name' => 'E2E Member',
			'role'         => 'subscriber',
		)
	);

	$folder = trailingslashit( WP_PLUGIN_DIR ) . dirname( FLEXIFY_DASHBOARD_E2E_SAMPLE_PLUGIN );

	wp_mkdir_p( $folder );
	// Switched on, it adds one menu item and one toolbar node: what the shell has to draw without a page load.
	$sample = "<?php\n/**\n * Plugin Name: E2E Sample Plugin\n * Description: Written by the Flexify Dashboard end-to-end tests and removed by them. Adds a menu item and a toolbar node.\n * Version: 1.0.0\n */\n"
		. "add_action( 'admin_menu', function() { add_menu_page( 'E2E Sample Menu', 'E2E Sample Menu', 'manage_options', 'fd-e2e-sample', '__return_null' ); } );\n"
		. "add_action( 'admin_bar_menu', function( \$bar ) { \$bar->add_node( array( 'id' => 'fd-e2e-sample', 'title' => 'E2E Sample Node' ) ); }, 100 );\n";

	// phpcs:ignore WordPress.WP.AlternativeFunctions -- test fixture.
	file_put_contents( trailingslashit( WP_PLUGIN_DIR ) . FLEXIFY_DASHBOARD_E2E_SAMPLE_PLUGIN, $sample );
	wp_mkdir_p( trailingslashit( WP_PLUGIN_DIR ) . dirname( FLEXIFY_DASHBOARD_E2E_DEPENDENT_PLUGIN ) );
	// phpcs:ignore WordPress.WP.AlternativeFunctions -- test fixture.
	file_put_contents(
		trailingslashit( WP_PLUGIN_DIR ) . FLEXIFY_DASHBOARD_E2E_DEPENDENT_PLUGIN,
		"<?php\n/**\n * Plugin Name: E2E Dependent Plugin\n * Description: Written by the Flexify Dashboard end-to-end tests and removed by them.\n * Version: 1.0.0\n * Requires Plugins: " . dirname( FLEXIFY_DASHBOARD_E2E_SAMPLE_PLUGIN ) . "\n */\n"
	);
	wp_clean_plugins_cache();

	$admin = get_user_by( 'login', FLEXIFY_DASHBOARD_E2E_LOGIN );
	$table = $wpdb->prefix . \MeuMouse\Flexify_Dashboard\Activity\ActivityDatabase::TABLE_SUFFIX;

	// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- test fixture, the plugin's own table.
	$wpdb->insert(
		$table,
		array(
			'user_id'     => $admin ? $admin->ID : 1,
			'action'      => 'updated',
			'object_type' => 'e2e',
			'object_id'   => 1,
			'old_value'   => wp_json_encode( array( 'title' => 'E2E before' ) ),
			'new_value'   => wp_json_encode( array( 'title' => 'E2E after' ) ),
			'ip_address'  => '192.0.2.10',
			'user_agent'  => 'Flexify Dashboard E2E',
			'metadata'    => wp_json_encode( array( 'title' => 'E2E activity entry' ) ),
			'created_at'  => current_time( 'mysql' ),
		)
	);

	return array(
		'member'   => is_wp_error( $member ) ? 0 : $member,
		'plugin'   => FLEXIFY_DASHBOARD_E2E_SAMPLE_PLUGIN,
		'dependent' => FLEXIFY_DASHBOARD_E2E_DEPENDENT_PLUGIN,
		'options'  => $wpdb->options,
		'activity' => (int) $wpdb->insert_id,
	);
}

/**
 * Turn the plugin's login screen on (`style_login`, which a licence normally unlocks), or put the
 * setting back as it was. The previous value is kept apart from the teardown backup, so the specs
 * that run after the login spec see the site as they expect.
 *
 * @param bool $on Whether the login screen should be on.
 * @return void
 */
function flexify_dashboard_e2e_login_screen( bool $on ): void {
	$settings = (array) get_option( 'flexify_dashboard_settings', array() );
	$saved    = get_option( 'flexify_e2e_login_settings' );

	if ( $on ) {
		if ( ! is_array( $saved ) ) {
			add_option( 'flexify_e2e_login_settings', array_intersect_key( $settings, array( 'style_login' => true ) ), '', false );
		}

		$settings['style_login'] = true;
	} elseif ( is_array( $saved ) ) {
		$settings = array_merge( array_diff_key( $settings, array( 'style_login' => true ) ), $saved );
		delete_option( 'flexify_e2e_login_settings' );
	} else {
		return;
	}

	update_option( 'flexify_dashboard_settings', $settings );
}

/** The editor the WhatsApp sign in spec signs in as, and their number. */
const FLEXIFY_DASHBOARD_E2E_WHATSAPP_LOGIN = 'fd_e2e_whatsapp';
const FLEXIFY_DASHBOARD_E2E_WHATSAPP_PHONE = '+5511960000090';

/**
 * Turn signing in with a WhatsApp code on, with an editor who has a number, or put everything back.
 *
 * Joinotify is not installed on the test site, so a must-use plugin loads a stand-in for the two
 * classes the sign in uses (tests/integration/stubs/joinotify-otp.php): no message is sent, and the
 * code is read back with `login-whatsapp code`. Where the real Joinotify is active nothing is
 * changed — the spec would send real codes — and `available` says so.
 *
 * @param bool $on Whether the sign in should be on.
 * @return array `available`, and when on `phone` and `user` (the editor's id).
 */
function flexify_dashboard_e2e_whatsapp_login( bool $on ): array {
	global $wpdb;

	$stub      = dirname( __DIR__, 3 ) . '/tests/integration/stubs/joinotify-otp.php';
	$mu_plugin = trailingslashit( WPMU_PLUGIN_DIR ) . 'flexify-dashboard-e2e-joinotify.php';
	$real      = class_exists( 'MeuMouse\Joinotify\Otp_Login\Otp_Code' ) && ! method_exists( 'MeuMouse\Joinotify\Otp_Login\Otp_Code', 'sent_code' );

	if ( $real ) {
		return array( 'available' => false );
	}

	// Codes and rate-limit counters of earlier runs: every run starts with none.
	// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- test fixture.
	$wpdb->query( "DELETE FROM {$wpdb->options} WHERE option_name LIKE 'flexify\_test\_otp\_%' OR option_name LIKE '\_transient\_flexify\_dashboard\_rl\_%' OR option_name LIKE '\_transient\_timeout\_flexify\_dashboard\_rl\_%'" );
	wp_cache_flush();

	$existing = get_user_by( 'login', FLEXIFY_DASHBOARD_E2E_WHATSAPP_LOGIN );
	$settings = (array) get_option( 'flexify_dashboard_settings', array() );
	$saved    = get_option( 'flexify_e2e_whatsapp_settings' );
	$keys     = array( 'enable_whatsapp_login' => true, 'whatsapp_login_allow_admins' => true );

	if ( ! $on ) {
		if ( $existing ) {
			wp_delete_user( $existing->ID );
		}

		if ( file_exists( $mu_plugin ) ) {
			wp_delete_file( $mu_plugin );
		}

		if ( is_array( $saved ) ) {
			// Saving merges into what is stored, so a key that was not there is put back as off, not removed.
			update_option( 'flexify_dashboard_settings', array_merge( $settings, array_fill_keys( array_keys( $keys ), false ), $saved ) );
			delete_option( 'flexify_e2e_whatsapp_settings' );
		}

		return array( 'available' => true );
	}

	if ( ! is_array( $saved ) ) {
		add_option( 'flexify_e2e_whatsapp_settings', array_intersect_key( $settings, $keys ), '', false );
	}

	update_option( 'flexify_dashboard_settings', array_merge( $settings, array( 'enable_whatsapp_login' => true, 'whatsapp_login_allow_admins' => false ) ) );

	wp_mkdir_p( WPMU_PLUGIN_DIR );
	file_put_contents( $mu_plugin, "<?php
/**
 * Written by the Flexify Dashboard end-to-end tests and removed by them: a stand-in for Joinotify's code delivery.
 */
if ( file_exists( " . var_export( $stub, true ) . " ) ) {
	require_once " . var_export( $stub, true ) . ";
}
" );

	$user_id = $existing ? $existing->ID : wp_insert_user(
		array(
			'user_login'   => FLEXIFY_DASHBOARD_E2E_WHATSAPP_LOGIN,
			'user_pass'    => wp_generate_password( 32 ),
			'user_email'   => FLEXIFY_DASHBOARD_E2E_WHATSAPP_LOGIN . '@example.test',
			'display_name' => 'E2E WhatsApp',
			'role'         => 'editor',
		)
	);

	update_user_meta( $user_id, 'joinotify_user_phone', FLEXIFY_DASHBOARD_E2E_WHATSAPP_PHONE );

	return array( 'available' => true, 'phone' => FLEXIFY_DASHBOARD_E2E_WHATSAPP_PHONE, 'user' => (int) $user_id );
}

/**
 * Mark of the store data the WooCommerce specs create, so teardown finds it whatever the specs did
 * to it (renamed, duplicated — a duplicate copies the meta —, trashed).
 */
const FLEXIFY_DASHBOARD_E2E_STORE_META = '_fd_e2e';

/** Billing email of the test orders: both order stores can query by it. */
const FLEXIFY_DASHBOARD_E2E_CUSTOMER = 'e2e-cliente@example.test';

/**
 * Delete the products and orders a previous `woo-data on` created.
 *
 * @return void
 */
function flexify_dashboard_e2e_woo_data_delete(): void {
	$products = get_posts(
		array(
			'post_type'   => array( 'product' ),
			'post_status' => array_keys( get_post_stati() ),
			'meta_key'    => FLEXIFY_DASHBOARD_E2E_STORE_META, // phpcs:ignore WordPress.DB.SlowDBQuery -- test fixture.
			'numberposts' => -1,
			'fields'      => 'ids',
		)
	);

	foreach ( $products as $product_id ) {
		$product = wc_get_product( $product_id );

		if ( $product ) {
			// `true` deletes for good, and a variable product takes its variations with it.
			$product->delete( true );
		}
	}

	/*
	 * Variations whose product is gone. WooCommerce takes the variations with a product it deletes,
	 * but only while it is active: a product deleted with it switched off leaves them behind, nameless,
	 * and the stock report lists them as links with no text. Nothing can reach them any more, so they
	 * go whoever made them.
	 */
	global $wpdb;

	// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- test fixture, one read.
	$orphans = $wpdb->get_col( "SELECT v.ID FROM {$wpdb->posts} v LEFT JOIN {$wpdb->posts} p ON p.ID = v.post_parent WHERE v.post_type = 'product_variation' AND p.ID IS NULL" );

	foreach ( array_map( 'intval', $orphans ) as $variation_id ) {
		wp_delete_post( $variation_id, true );
	}

	$orders = wc_get_orders(
		array(
			'billing_email' => FLEXIFY_DASHBOARD_E2E_CUSTOMER,
			'status'        => array_merge( array_keys( wc_get_order_statuses() ), array( 'trash' ) ),
			'limit'         => -1,
		)
	);

	foreach ( $orders as $order ) {
		$order->delete( true );
	}

	// The customer the customers spec creates.
	$created = get_user_by( 'email', 'e2e-novo@example.test' );

	if ( $created ) {
		require_once ABSPATH . 'wp-admin/includes/user.php';
		wp_delete_user( $created->ID );
	}

	// Products the import spec created from a file, and brands the catalog spec added.
	foreach ( get_posts( array( 'post_type' => 'product', 'post_status' => 'any', 'numberposts' => -1, 's' => 'E2E', 'fields' => 'ids' ) ) as $product_id ) {
		$product = wc_get_product( $product_id );

		if ( $product && 0 === strpos( $product->get_name(), 'E2E ' ) ) {
			$product->delete( true );
		}
	}

	if ( taxonomy_exists( 'product_brand' ) ) {
		foreach ( get_terms( array( 'taxonomy' => 'product_brand', 'hide_empty' => false ) ) as $term ) {
			if ( 0 === strpos( $term->name, 'E2E ' ) ) {
				wp_delete_term( $term->term_id, 'product_brand' );
			}
		}
	}

	// The report keeps the guest after the orders go; the next run would find two of them.
	$customers = '\Automattic\WooCommerce\Admin\API\Reports\Customers\DataStore';

	if ( class_exists( $customers ) ) {
		$guest = $customers::get_guest_id_by_email( FLEXIFY_DASHBOARD_E2E_CUSTOMER );

		if ( $guest ) {
			$customers::delete_customer( $guest );
		}
	}
}

/**
 * An order of the test customer.
 *
 * @param WC_Product $product  What was bought.
 * @param int        $quantity How many.
 * @param string     $status   Order status.
 * @return WC_Order
 */
function flexify_dashboard_e2e_order( WC_Product $product, int $quantity, string $status ): WC_Order {
	$order = wc_create_order();

	$order->add_product( $product, $quantity );
	$order->set_billing_first_name( 'E2E' );
	$order->set_billing_last_name( 'Cliente' );
	$order->set_billing_email( FLEXIFY_DASHBOARD_E2E_CUSTOMER );
	$order->set_billing_city( 'São Paulo' );
	$order->set_billing_country( 'BR' );
	$order->update_meta_data( FLEXIFY_DASHBOARD_E2E_STORE_META, '1' );
	$order->calculate_totals();
	$order->set_status( $status );
	$order->save();

	// Analytics imports orders in the background; the specs read the reports right away.
	$scheduler = '\Automattic\WooCommerce\Internal\Admin\Schedulers\OrdersScheduler';

	if ( class_exists( $scheduler ) ) {
		$scheduler::import( $order->get_id() );
	}

	return $order;
}

/**
 * Create (or, with `$on` false, delete) the store the WooCommerce specs work on: a simple product,
 * a draft, a variable product with two variations, and two orders. Every name starts with `E2E `.
 *
 * @param bool $on Whether the data should exist.
 * @return array What was created, with the screens' paths under /wp-admin/.
 */
function flexify_dashboard_e2e_woo_data( bool $on ): array {
	if ( ! class_exists( 'WooCommerce' ) ) {
		return array( 'woo' => false );
	}

	flexify_dashboard_e2e_woo_data_delete();

	if ( ! $on ) {
		return array( 'woo' => true, 'deleted' => true );
	}

	$simple = new WC_Product_Simple();
	$simple->set_name( 'E2E Camiseta' );
	$simple->set_sku( 'E2E-TSH' );
	$simple->set_regular_price( '59.90' );
	$simple->set_status( 'publish' );
	$simple->update_meta_data( FLEXIFY_DASHBOARD_E2E_STORE_META, '1' );
	$simple->save();

	$draft = new WC_Product_Simple();
	$draft->set_name( 'E2E Rascunho' );
	$draft->set_regular_price( '10' );
	$draft->set_status( 'draft' );
	$draft->update_meta_data( FLEXIFY_DASHBOARD_E2E_STORE_META, '1' );
	$draft->save();

	$size = new WC_Product_Attribute();
	$size->set_name( 'Tamanho' );
	$size->set_options( array( 'P', 'M' ) );
	$size->set_visible( true );
	$size->set_variation( true );

	$variable = new WC_Product_Variable();
	$variable->set_name( 'E2E Tênis' );
	$variable->set_attributes( array( $size ) );
	$variable->set_status( 'publish' );
	$variable->update_meta_data( FLEXIFY_DASHBOARD_E2E_STORE_META, '1' );
	$variable->save();

	foreach ( array( 'P' => '100', 'M' => '110' ) as $option => $price ) {
		$variation = new WC_Product_Variation();
		$variation->set_parent_id( $variable->get_id() );
		$variation->set_attributes( array( 'tamanho' => $option ) );
		$variation->set_regular_price( $price );
		$variation->save();
	}

	WC_Product_Variable::sync( $variable->get_id() );

	$review = wp_insert_comment(
		array(
			'comment_post_ID'      => $simple->get_id(),
			'comment_author'       => 'E2E Leitora',
			'comment_author_email' => 'e2e-leitora@example.test',
			'comment_content'      => 'E2E muito boa a camiseta.',
			'comment_type'         => 'review',
			'comment_approved'     => 0,
		)
	);
	update_comment_meta( $review, 'rating', 4 );

	$processing = flexify_dashboard_e2e_order( $simple, 2, 'processing' );
	$pending    = flexify_dashboard_e2e_order( $simple, 1, 'pending' );
	$hpos       = class_exists( '\Automattic\WooCommerce\Utilities\OrderUtil' ) && \Automattic\WooCommerce\Utilities\OrderUtil::custom_orders_table_usage_is_enabled();

	return array(
		'woo'      => true,
		'products' => array(
			'simple'   => $simple->get_id(),
			'draft'    => $draft->get_id(),
			'variable' => $variable->get_id(),
		),
		'orders'   => array(
			'processing' => $processing->get_id(),
			'pending'    => $pending->get_id(),
		),
		'paths'    => array(
			'products' => 'edit.php?post_type=product',
			'orders'   => $hpos ? 'admin.php?page=wc-orders' : 'edit.php?post_type=shop_order',
			'customers' => 'admin.php?page=wc-admin&path=/customers',
		),
		'customer' => FLEXIFY_DASHBOARD_E2E_CUSTOMER,
	);
}

/**
 * WooCommerce options the store settings specs change, put back by `woo-settings off`.
 */
const FLEXIFY_DASHBOARD_E2E_STORE_OPTIONS = array( 'woocommerce_notify_low_stock_amount', 'woocommerce_coming_soon', 'woocommerce_store_pages_only', 'woocommerce_bacs_settings', 'woocommerce_bacs_accounts', 'woocommerce_gateway_order', 'woocommerce_calc_taxes', 'woocommerce_new_order_settings', 'woocommerce_pickup_location_settings', 'pickup_location_pickup_locations' );

/**
 * The shipping zones and classes the specs created (every name starts with `E2E `), or, with
 * `$delete`, nothing left of them.
 *
 * @param bool $delete Whether to delete them.
 * @return array Zones with their locations and methods (method settings as stored), and class names.
 */
function flexify_dashboard_e2e_shipping( bool $delete = false ): array {
	if ( ! class_exists( 'WC_Shipping_Zones' ) ) {
		return array();
	}

	$zones = array();

	foreach ( WC_Shipping_Zones::get_zones() as $data ) {
		if ( 0 !== strpos( (string) $data['zone_name'], 'E2E ' ) ) {
			continue;
		}

		if ( $delete ) {
			WC_Shipping_Zones::delete_zone( (int) $data['id'] );
			continue;
		}

		$methods = array();

		foreach ( $data['shipping_methods'] as $method ) {
			$methods[] = array( 'id' => $method->id, 'enabled' => 'yes' === $method->enabled, 'cost' => $method->get_option( 'cost' ) );
		}

		$zones[] = array(
			'name'      => $data['zone_name'],
			'locations' => array_map( fn( $location ) => $location->type . ':' . $location->code, $data['zone_locations'] ),
			'methods'   => $methods,
		);
	}

	$classes = array();

	foreach ( get_terms( array( 'taxonomy' => 'product_shipping_class', 'hide_empty' => false ) ) as $term ) {
		if ( 0 !== strpos( $term->name, 'E2E ' ) ) {
			continue;
		}

		if ( $delete ) {
			wp_delete_term( $term->term_id, 'product_shipping_class' );
		} else {
			$classes[] = $term->name;
		}
	}

	return array( 'zones' => $zones, 'classes' => $classes );
}

/**
 * Install or remove a must-use plugin that adds a settings tab the way an extension does: a
 * `WC_Settings_Page` with a text field, a field of a type the panel has no control for, and a save
 * hook that reads `$_POST` like most extensions do. With `on`, the store options the specs change are
 * backed up; with `off`, they are restored.
 *
 * @param string $mode `on`, `off`, or `check` (what the extension stored).
 * @return array
 */
function flexify_dashboard_e2e_woo_settings( string $mode ): array {
	$file = trailingslashit( WPMU_PLUGIN_DIR ) . 'flexify-dashboard-e2e-woo-settings.php';
	$backup = 'flexify_dashboard_e2e_store_options';

	if ( 'shipping' === $mode ) {
		return flexify_dashboard_e2e_shipping();
	}

	if ( 'taxes' === $mode ) {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- test fixture.
		return array( 'rates' => $wpdb->get_col( "SELECT CONCAT( tax_rate_country, ':', tax_rate_state, ':', tax_rate ) FROM {$wpdb->prefix}woocommerce_tax_rates WHERE tax_rate_name LIKE 'E2E%' ORDER BY tax_rate_order" ) );
	}

	if ( 'emails' === $mode ) {
		$settings = (array) get_option( 'woocommerce_new_order_settings', array() );

		return array( 'subject' => (string) ( $settings['subject'] ?? '' ) );
	}

	if ( 'pickup' === $mode ) {
		return array( 'locations' => array_column( (array) get_option( 'pickup_location_pickup_locations', array() ), 'name' ) );
	}

	if ( 'payments' === $mode ) {
		$bacs = (array) get_option( 'woocommerce_bacs_settings', array() );

		return array(
			'enabled'  => 'yes' === ( $bacs['enabled'] ?? 'no' ),
			'title'    => (string) ( $bacs['title'] ?? '' ),
			'accounts' => array_column( (array) get_option( 'woocommerce_bacs_accounts', array() ), 'account_name' ),
		);
	}

	if ( 'check' === $mode ) {
		return array(
			'text'  => get_option( 'flexify_e2e_text', '' ),
			'heard' => get_option( 'flexify_e2e_heard', '' ),
			'low_stock' => get_option( 'woocommerce_notify_low_stock_amount' ),
			'coming_soon' => get_option( 'woocommerce_coming_soon' ),
		);
	}

	if ( 'off' === $mode ) {
		if ( file_exists( $file ) ) {
			wp_delete_file( $file );
		}

		$saved = get_option( $backup );

		if ( is_array( $saved ) ) {
			foreach ( $saved as $name => $value ) {
				false === $value ? delete_option( $name ) : update_option( $name, $value );
			}
		}

		delete_option( $backup );
		flexify_dashboard_e2e_shipping( true );

		if ( class_exists( 'WC_Tax' ) ) {
			global $wpdb;

			// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- test fixture.
			foreach ( $wpdb->get_col( "SELECT tax_rate_id FROM {$wpdb->prefix}woocommerce_tax_rates WHERE tax_rate_name LIKE 'E2E%'" ) as $rate_id ) {
				WC_Tax::_delete_tax_rate( (int) $rate_id );
			}

			foreach ( WC_Tax::get_tax_class_slugs() as $slug ) {
				if ( 0 === strpos( $slug, 'e2e-' ) ) {
					WC_Tax::delete_tax_class_by( 'slug', $slug );
				}
			}
		}
		delete_option( 'flexify_e2e_text' );
		delete_option( 'flexify_e2e_heard' );

		return array( 'off' => true );
	}

	if ( ! get_option( $backup ) ) {
		$saved = array();

		foreach ( FLEXIFY_DASHBOARD_E2E_STORE_OPTIONS as $name ) {
			$saved[ $name ] = get_option( $name );
		}

		update_option( $backup, $saved, false );
	}

	// The tax tab only exists while taxes are on.
	update_option( 'woocommerce_calc_taxes', 'yes' );

	wp_mkdir_p( WPMU_PLUGIN_DIR );

	$code = <<<'PHP'
<?php
// Written by the Flexify Dashboard end-to-end tests and removed by their teardown.
add_filter( 'woocommerce_get_settings_pages', function ( $pages ) {
	if ( ! class_exists( 'WC_Settings_Page' ) ) {
		return $pages;
	}

	$pages[] = new class() extends WC_Settings_Page {
		public function __construct() {
			$this->id    = 'e2e';
			$this->label = 'E2E Settings';
			parent::__construct();
		}

		protected function get_settings_for_default_section() {
			return array(
				array( 'title' => 'E2E group', 'type' => 'title', 'id' => 'flexify_e2e_group' ),
				array( 'title' => 'E2E text', 'id' => 'flexify_e2e_text', 'type' => 'text', 'default' => '' ),
				array( 'title' => 'E2E picker', 'id' => 'flexify_e2e_picker', 'type' => 'e2e_picker' ),
				array( 'type' => 'sectionend', 'id' => 'flexify_e2e_group' ),
			);
		}
	};

	return $pages;
} );

// A page an extension adds under the WooCommerce menu, which the panel does not draw.
add_action( 'admin_menu', function () {
	add_submenu_page( 'woocommerce', 'E2E Extensão', 'E2E Extensão', 'manage_woocommerce', 'e2e-extension', function () {
		echo '<div class="wrap"><h1>E2E extension page</h1><p>Content of the extension.</p><div id="e2e-extension-flex" class="flex-col" style="display: flex"></div></div>';
	} );
}, 99 );

add_action( 'woocommerce_update_options_e2e', function () {
	// phpcs:ignore WordPress.Security.NonceVerification.Missing -- the save already checked it.
	update_option( 'flexify_e2e_heard', sanitize_text_field( wp_unslash( $_POST['flexify_e2e_text'] ?? '' ) ) );
} );
PHP;

	file_put_contents( $file, $code ); // phpcs:ignore WordPress.WP.AlternativeFunctions -- test fixture.

	return array( 'on' => file_exists( $file ) );
}

/**
 * Extras of an order the order specs read: an additional checkout field (registered by a must-use
 * plugin, as an extension would) filled in on the processing order, cost of goods turned on with a
 * cost on the simple product, an order attribution from a campaign, an extension's order panel
 * (`flexify-dashboard/woocommerce/order-panels`) whose buttons call a route of the same plugin, and
 * a column an extension adds to WooCommerce's orders list.
 * `off` removes the plugin and puts the feature back as it was.
 *
 * @param string $mode `on` or `off`.
 * @param int    $order_id The fixture's processing order (with `on`).
 * @param int    $product_id The fixture's simple product (with `on`).
 * @return array
 */
function flexify_dashboard_e2e_order_extras( string $mode, int $order_id = 0, int $product_id = 0 ): array {
	$file = trailingslashit( WPMU_PLUGIN_DIR ) . 'flexify-dashboard-e2e-checkout-field.php';
	$features = wc_get_container()->get( \Automattic\WooCommerce\Internal\Features\FeaturesController::class );
	$backup = 'flexify_dashboard_e2e_cogs';

	if ( 'off' === $mode ) {
		if ( file_exists( $file ) ) {
			wp_delete_file( $file );
		}

		delete_option( 'flexify_dashboard_e2e_runs' );
		delete_metadata( 'user', 0, 'e2e_handle', '', true );
		delete_metadata( 'term', 0, 'e2e_term_code', '', true );

		$was = get_option( $backup, null );

		if ( null !== $was ) {
			$features->change_feature_enable( 'cost_of_goods_sold', 'yes' === $was );
			delete_option( $backup );
		}

		return array( 'off' => true );
	}

	if ( null === get_option( $backup, null ) ) {
		update_option( $backup, $features->feature_is_enabled( 'cost_of_goods_sold' ) ? 'yes' : 'no', false );
	}

	$features->change_feature_enable( 'cost_of_goods_sold', true );

	wp_mkdir_p( WPMU_PLUGIN_DIR );
	$code = <<<'PHP'
<?php
// Written by the Flexify Dashboard end-to-end tests and removed by their teardown.
add_action( 'woocommerce_init', function () {
	if ( function_exists( 'woocommerce_register_additional_checkout_field' ) ) {
		woocommerce_register_additional_checkout_field( array( 'id' => 'e2e/gift-message', 'label' => 'E2E Gift message', 'location' => 'order', 'type' => 'text' ) );
	}
} );

// An extension's route: what the panel's buttons call. It answers with the values it got.
add_action( 'rest_api_init', function () {
	register_rest_route( 'flexify-e2e/v1', '/orders/(?P<id>\d+)/ping', array(
		'methods' => 'POST',
		'permission_callback' => fn() => current_user_can( 'edit_shop_orders' ),
		'callback' => function ( WP_REST_Request $request ) {
			$received = (string) ( $request->get_param( 'amount' ) ?? $request->get_param( 'code' ) ?? '' );

			return array( 'message' => 'E2E received ' . $received );
		},
	) );
} );

// A column in WooCommerce's orders list, registered as extensions do: in an admin request only.
if ( is_admin() ) {
	$add_column = fn( $columns ) => $columns + array( 'e2e_erp' => 'E2E ERP', 'e2e_runs' => 'E2E Runs' );
	$draw_column = function ( $column, $order ) {
		$id = is_object( $order ) ? $order->get_id() : $order;

		if ( 'e2e_erp' === $column ) {
			// The badge is what the list keeps; the handler, the script and the button are not.
			echo '<span style="padding:2px 8px;color:#fff;background:#0a6b2a" onclick="window.e2eLeak = 1">ERP ' . (int) $id . '</span><script>window.e2eLeak = 1</script><button type="button">Send</button>';
		}

		// How many times the bulk action below was run on the order.
		if ( 'e2e_runs' === $column ) {
			echo 'Runs ' . (int) ( get_option( 'flexify_dashboard_e2e_runs', array() )[ (int) $id ] ?? 0 );
		}
	};

	add_filter( 'manage_woocommerce_page_wc-orders_columns', $add_column );
	add_filter( 'manage_edit-shop_order_columns', $add_column );
	add_action( 'manage_woocommerce_page_wc-orders_custom_column', $draw_column, 10, 2 );
	add_action( 'manage_shop_order_posts_custom_column', $draw_column, 10, 2 );

	// A bulk action in the same list, registered and handled by the hooks of the native one.
	$add_action = fn( $actions ) => $actions + array( 'e2e_send' => 'E2E Send to ERP' );
	$run_action = function ( $redirect, $action, $ids ) {
		if ( 'e2e_send' === $action ) {
			$runs = (array) get_option( 'flexify_dashboard_e2e_runs', array() );

			foreach ( (array) $ids as $id ) {
				$runs[ (int) $id ] = (int) ( $runs[ (int) $id ] ?? 0 ) + 1;
			}

			update_option( 'flexify_dashboard_e2e_runs', $runs, false );
		}

		return $redirect;
	};

	add_filter( 'bulk_actions-woocommerce_page_wc-orders', $add_action );
	add_filter( 'bulk_actions-edit-shop_order', $add_action );
	add_filter( 'handle_bulk_actions-woocommerce_page_wc-orders', $run_action, 10, 3 );
	add_filter( 'handle_bulk_actions-edit-shop_order', $run_action, 10, 3 );

	// A column in WooCommerce's products list and one in WordPress's users list.
	add_filter( 'manage_edit-product_columns', fn( $columns ) => $columns + array( 'e2e_stockist' => 'E2E Stockist' ) );
	add_action( 'manage_product_posts_custom_column', function ( $column, $id ) {
		if ( 'e2e_stockist' === $column ) {
			echo 'Stockist ' . (int) $id;
		}
	}, 10, 2 );
	add_filter( 'manage_users_columns', fn( $columns ) => $columns + array( 'e2e_tier' => 'E2E Tier' ) );
	add_filter( 'manage_users_custom_column', fn( $value, $column, $id ) => 'e2e_tier' === $column ? 'Tier ' . (int) $id : $value, 10, 3 );

	// What an extension prints inside the order's native screen: under the billing address, in the totals.
	add_action( 'woocommerce_admin_order_data_after_billing_address', function ( $order ) {
		echo '<p class="form-field"><strong>E2E Tax ID:</strong> ID-' . (int) $order->get_id() . '</p><script>window.e2eLeak = 1</script><input type="text" name="e2e_leak" />';
	} );
	add_action( 'woocommerce_admin_order_totals_after_total', function ( $order_id ) {
		echo '<tr><td class="label">E2E Points:</td><td width="1%"></td><td class="total">Points ' . (int) $order_id . '</td></tr>';
	} );

	// A field in the order's billing address, and a contact method of a user: both are data already.
	// Late, as a plugin of the site may answer this filter with a list of its own.
	add_filter( 'woocommerce_admin_billing_fields', fn( $fields ) => $fields + array( 'e2e_doc' => array( 'label' => 'E2E Document', 'show' => false ) ), 999 );
	add_filter( 'user_contactmethods', fn( $methods ) => $methods + array( 'e2e_handle' => 'E2E Handle' ) );

	// Links in the rows of the orders and the users lists, and a state beside a product's name.
	add_filter( 'woocommerce_admin_order_actions', function ( $actions, $order ) {
		$actions['e2e_label'] = array( 'url' => admin_url( 'admin.php?page=e2e-label&order=' . $order->get_id() ), 'name' => 'E2E Print label', 'action' => 'e2e_label' );

		return $actions;
	}, 10, 2 );
	add_filter( 'user_row_actions', function ( $actions, $user ) {
		$actions['e2e_audit'] = '<a href="' . esc_url( admin_url( 'admin.php?page=e2e-audit&user=' . $user->ID ) ) . '">E2E Audit</a>';

		return $actions;
	}, 10, 2 );
	add_filter( 'display_post_states', function ( $states, $post ) {
		if ( 'product' === $post->post_type ) {
			$states['e2e_synced'] = 'E2E Synced';
		}

		return $states;
	}, 10, 2 );

	// What an extension prints on WordPress's screens: under a plugin, in Tools, above the updates.
	add_action( 'after_plugin_row', function ( $file ) {
		if ( 0 === strpos( $file, 'flexify-dashboard/' ) ) {
			echo '<tr class="plugin-update-tr"><td colspan="4"><div class="notice inline"><p>E2E licence note for ' . esc_html( $file ) . '</p></div></td></tr>';
		}
	} );
	add_action( 'tool_box', function () {
		echo '<div class="card"><h2 class="title">E2E Exporter</h2><p>E2E exports everything.</p><form><button>Run</button></form></div>';
	} );
	add_action( 'core_upgrade_preamble', function () {
		echo '<p>E2E updates are managed by the agency.</p>';
	} );

	// A classic dashboard widget.
	add_action( 'wp_dashboard_setup', function () {
		wp_add_dashboard_widget( 'e2e_classic', 'E2E Classic widget', function () {
			echo '<p>E2E classic widget content</p>';
		} );
	} );
}

// A field in the form of a term, which a plugin can only echo on the native screen: described instead.
add_filter( 'flexify-dashboard/fields/term', function ( $groups, $term, $context ) {
	if ( 'category' === ( $context['type'] ?? '' ) ) {
		$groups[] = array(
			'id' => 'e2e-term',
			'title' => 'E2E Term data',
			'fields' => array( array( 'id' => 'e2e_term_code', 'type' => 'text', 'label' => 'E2E Code' ) ),
		);
	}

	return $groups;
}, 10, 3 );

// A column of the orders report in Analytics: the value is already in WooCommerce's answer.
add_filter( 'flexify-dashboard/woocommerce/analytics-reports', function ( $reports ) {
	$reports['orders']['columns'][] = array( 'key' => 'order_id', 'label' => 'E2E Order ID', 'format' => 'text' );

	return $reports;
} );

add_filter( 'flexify-dashboard/woocommerce/order-panels', function ( $panels, $order ) {
	$request = array( 'namespace' => 'flexify-e2e/v1', 'route' => 'orders/' . $order->get_id() . '/ping' );

	$panels[] = array(
		'id' => 'e2e-gateway',
		'title' => 'E2E Gateway',
		'badges' => array( array( 'label' => 'Authorized', 'tone' => 'success' ) ),
		'rows' => array(
			array( 'label' => 'Payment ID', 'value' => 'e2e-pay-123', 'copy' => true ),
			array( 'label' => 'Empty', 'value' => '' ),
		),
		'items' => array( array( 'id' => 'track-1', 'title' => 'E2E Carrier', 'description' => 'BR123456789', 'meta' => '01/12/2026' ) ),
		'actions' => array(
			array( 'id' => 'capture', 'label' => 'Capture payment', 'variant' => 'primary', 'confirm' => 'Capture at E2E Gateway?', 'prompt' => array( 'name' => 'amount', 'label' => 'Amount', 'type' => 'number' ), 'request' => $request ),
			array( 'id' => 'nowhere', 'label' => 'Dropped: no link, no request' ),
		),
		'form' => array(
			'label' => 'Add tracking code',
			'fields' => array( array( 'id' => 'code', 'type' => 'text', 'label' => 'Tracking code' ) ),
			'submit' => array( 'label' => 'Save tracking', 'request' => $request ),
		),
	);

	return $panels;
}, 10, 2 );
PHP;
	file_put_contents( $file, $code ); // phpcs:ignore WordPress.WP.AlternativeFunctions -- test fixture.

	$product = wc_get_product( $product_id );
	$order = wc_get_order( $order_id );

	if ( $product && $order ) {
		$product->set_cogs_value( 20 );
		$product->save();

		foreach ( $order->get_items() as $item ) {
			$item->set_cogs_value( 20 * $item->get_quantity() );
			$item->save();
		}

		$order->update_meta_data( '_wc_other/e2e/gift-message', 'Feliz aniversário' );

		// What WooCommerce's attribution script stores for a visit from a campaign.
		$order->update_meta_data( '_wc_order_attribution_source_type', 'utm' );
		$order->update_meta_data( '_wc_order_attribution_utm_source', 'google' );
		$order->update_meta_data( '_wc_order_attribution_utm_medium', 'cpc' );
		$order->update_meta_data( '_wc_order_attribution_utm_campaign', 'e2e-campaign' );
		$order->update_meta_data( '_wc_order_attribution_device_type', 'Mobile' );
		$order->update_meta_data( '_wc_order_attribution_session_pages', '4' );
		$order->calculate_cogs_total_value();
		$order->save();
	}

	return array( 'on' => true );
}

/**
 * What the status specs read: a log line under the `e2e-flexify` source and a scheduled action
 * (`flexify_e2e_action`). `off` removes them, with the API keys and webhooks the specs created.
 *
 * @param bool $on Whether the data should exist.
 * @return array
 */
function flexify_dashboard_e2e_status_data( bool $on ): array {
	global $wpdb;

	if ( function_exists( 'as_unschedule_all_actions' ) ) {
		as_unschedule_all_actions( 'flexify_e2e_action' );
	}

	// phpcs:disable WordPress.DB.DirectDatabaseQuery -- test fixture.
	$wpdb->query( "DELETE FROM {$wpdb->prefix}woocommerce_api_keys WHERE description LIKE 'E2E%'" );
	// phpcs:enable

	foreach ( wc_get_container()->get( \Automattic\WooCommerce\Internal\Admin\Logging\FileV2\FileController::class )->get_files( array( 'source' => 'e2e-flexify', 'exact_source' => true ) ) as $file ) {
		$file->delete();
	}

	// The fatal error is written into the site's real `fatal-errors` log, next to whatever the site
	// logged by itself: only the fixture's own lines are taken back out.
	foreach ( wc_get_container()->get( \Automattic\WooCommerce\Internal\Admin\Logging\FileV2\FileController::class )->get_files( array( 'source' => 'fatal-errors', 'exact_source' => true ) ) as $file ) {
		$lines = (array) file( $file->get_path() );
		$kept = array_filter( $lines, fn( $line ) => false === strpos( $line, 'E2E fatal error' ) );

		if ( count( $kept ) !== count( $lines ) ) {
			$kept ? file_put_contents( $file->get_path(), implode( '', $kept ) ) : $file->delete();
		}
	}

	foreach ( (array) WC_Data_Store::load( 'webhook' )->search_webhooks( array( 'search' => 'E2E', 'limit' => -1 ) ) as $webhook_id ) {
		$webhook = wc_get_webhook( $webhook_id );

		if ( $webhook && 0 === strpos( $webhook->get_name(), 'E2E ' ) ) {
			$webhook->delete( true );
		}
	}

	if ( ! $on ) {
		return array( 'off' => true );
	}

	wc_get_logger()->info( 'E2E log line', array( 'source' => 'e2e-flexify' ) );

	// The same fatal twice, as WooCommerce's shutdown handler logs it, to be shown once with its count.
	$thrown_in = WP_PLUGIN_DIR . '/e2e-broken/broken.php';

	for ( $i = 0; $i < 2; $i++ ) {
		wc_get_logger()->critical(
			'Uncaught Exception: E2E fatal error in ' . $thrown_in . ':12',
			array( 'source' => 'fatal-errors', 'error' => array( 'type' => E_ERROR, 'file' => $thrown_in, 'line' => 12 ), 'backtrace' => true )
		);
	}
	as_schedule_single_action( time() + DAY_IN_SECONDS, 'flexify_e2e_action', array(), 'flexify-e2e' );

	return array( 'on' => true );
}

/**
 * Install or remove a must-use plugin that adds two tabs to "Product data" the way an extension does:
 * one it describes to the product editor (`flexify-dashboard/woocommerce/product-data-panels`) and one
 * it does not, which stays in the "classic editor only" notice.
 *
 * @param string $mode `on`, `off` (also clears what the editor stored on the product) or `check`.
 * @param int    $product_id The product the spec edits (with `off` and `check`).
 * @return array
 */
function flexify_dashboard_e2e_product_panel( string $mode, int $product_id = 0 ): array {
	$file = trailingslashit( WPMU_PLUGIN_DIR ) . 'flexify-dashboard-e2e-product-panel.php';
	$keys = array( 'enabled' => 'e2e_panel_enabled', 'amount' => 'e2e_panel_amount', 'mode' => 'e2e_panel_mode', 'locked' => 'e2e_panel_locked' );

	if ( 'check' === $mode ) {
		return array_map( fn( $key ) => (string) get_post_meta( $product_id, $key, true ), $keys );
	}

	if ( 'off' === $mode ) {
		if ( file_exists( $file ) ) {
			wp_delete_file( $file );
		}

		foreach ( $keys as $key ) {
			delete_post_meta( $product_id, $key );
		}

		return array( 'off' => true );
	}

	wp_mkdir_p( WPMU_PLUGIN_DIR );

	$code = <<<'PHP'
<?php
// Written by the Flexify Dashboard end-to-end tests and removed by their teardown.
add_filter( 'woocommerce_product_data_tabs', function ( $tabs ) {
	$tabs['e2e_panel'] = array( 'label' => 'E2E Panel', 'target' => 'e2e_panel_data', 'class' => array( 'hide_if_grouped' ), 'priority' => 80 );
	$tabs['e2e_legacy'] = array( 'label' => 'E2E Legacy', 'target' => 'e2e_legacy_data', 'class' => array(), 'priority' => 81 );

	return $tabs;
} );

add_filter( 'flexify-dashboard/woocommerce/product-data-panels', function ( $panels ) {
	$panels['e2e_panel'] = array(
		'notices' => array( array( 'type' => 'info', 'message' => 'E2E panel notice.' ) ),
		'groups' => array(
			array(
				'id' => 'main',
				'title' => 'E2E group',
				'fields' => array(
					array( 'id' => 'e2e_panel_enabled', 'type' => 'checkbox', 'label' => 'E2E enabled' ),
					array( 'id' => 'e2e_panel_amount', 'type' => 'number', 'label' => 'E2E amount', 'step' => '0.01', 'depends_on' => array( 'e2e_panel_enabled' => 'yes' ) ),
					array( 'id' => 'e2e_panel_mode', 'type' => 'select', 'label' => 'E2E mode', 'options' => array( 'fixed' => 'Fixed', 'percent' => 'Percent' ) ),
					array( 'id' => 'e2e_panel_locked', 'type' => 'text', 'label' => 'E2E locked', 'disabled' => true ),
				),
			),
		),
	);

	return $panels;
} );
PHP;

	file_put_contents( $file, $code ); // phpcs:ignore WordPress.WP.AlternativeFunctions -- test fixture.

	return array( 'on' => file_exists( $file ) );
}

$flexify_dashboard_e2e_command = $args[0] ?? '';

switch ( $flexify_dashboard_e2e_command ) {
	case 'setup':
		// A run that crashed before teardown left its backup behind: restore it first, so the
		// backup taken now is of the site's real state and not of the previous run's test values.
		if ( false === get_option( FLEXIFY_DASHBOARD_E2E_BACKUP ) ) {
			$backup = array(
				'woo'     => is_plugin_active( FLEXIFY_DASHBOARD_E2E_WOO ),
				'options' => array(),
			);

			foreach ( flexify_dashboard_e2e_option_names() as $name ) {
				$backup['options'][ $name ] = get_option( $name );
			}

			add_option( FLEXIFY_DASHBOARD_E2E_BACKUP, $backup, '', false );
		}

		flexify_dashboard_e2e_delete_user();

		$user_id = wp_insert_user(
			array(
				'user_login'   => FLEXIFY_DASHBOARD_E2E_LOGIN,
				'user_pass'    => wp_generate_password( 32 ),
				'user_email'   => FLEXIFY_DASHBOARD_E2E_LOGIN . '@example.test',
				'display_name' => 'E2E Admin',
				'first_name'   => 'E2E',
				'role'         => 'administrator',
			)
		);

		if ( is_wp_error( $user_id ) ) {
			WP_CLI::error( $user_id->get_error_message() );
		}

		flexify_dashboard_e2e_out(
			array(
				'home'    => home_url( '/' ),
				'admin'   => admin_url(),
				'user'    => array( 'id' => $user_id, 'login' => FLEXIFY_DASHBOARD_E2E_LOGIN ),
				'cookies' => flexify_dashboard_e2e_cookies( $user_id ),
				'woo'     => is_plugin_active( FLEXIFY_DASHBOARD_E2E_WOO ),
			)
		);
		break;

	case 'woo':
		flexify_dashboard_e2e_out( array( 'woo' => flexify_dashboard_e2e_woo( 'on' === ( $args[1] ?? '' ) ) ) );
		break;

	case 'widgets':
		flexify_dashboard_e2e_out( array( 'widgets' => flexify_dashboard_e2e_widgets( 'on' === ( $args[1] ?? '' ) ) ) );
		break;

	case 'integrations':
		if ( 'check' === ( $args[1] ?? '' ) ) {
			flexify_dashboard_e2e_out( flexify_dashboard_e2e_integrations_check() );
		} else {
			flexify_dashboard_e2e_out( array( 'integrations' => flexify_dashboard_e2e_integrations( 'on' === ( $args[1] ?? '' ) ) ) );
		}
		break;

	case 'content':
		if ( 'on' === ( $args[1] ?? '' ) ) {
			flexify_dashboard_e2e_content_screens( true );
			flexify_dashboard_e2e_out( flexify_dashboard_e2e_content() );
		} else {
			flexify_dashboard_e2e_content_screens( false );
			flexify_dashboard_e2e_delete_content();
			flexify_dashboard_e2e_out( array( 'ok' => true ) );
		}
		break;

	case 'admin':
		flexify_dashboard_e2e_out( flexify_dashboard_e2e_admin( 'on' === ( $args[1] ?? '' ) ) );
		break;

	case 'login':
		flexify_dashboard_e2e_login_screen( 'on' === ( $args[1] ?? '' ) );
		flexify_dashboard_e2e_out( array( 'ok' => true ) );
		break;

	case 'login-whatsapp':
		if ( 'code' === ( $args[1] ?? '' ) ) {
			// The stand-in keeps the code it "sent": the must-use plugin loaded it for this process too.
			flexify_dashboard_e2e_out( array( 'code' => (string) get_option( 'flexify_test_otp_' . md5( FLEXIFY_DASHBOARD_E2E_WHATSAPP_PHONE ), '' ) ) );
		} else {
			flexify_dashboard_e2e_out( flexify_dashboard_e2e_whatsapp_login( 'on' === ( $args[1] ?? '' ) ) );
		}
		break;

	case 'woo-data':
		flexify_dashboard_e2e_out( flexify_dashboard_e2e_woo_data( 'on' === ( $args[1] ?? '' ) ) );
		break;

	case 'woo-product':
		$product = wc_get_product( absint( $args[1] ?? 0 ) );

		flexify_dashboard_e2e_out(
			$product ? array(
				'gtin'   => $product->get_global_unique_id(),
				'brands' => wp_get_object_terms( $product->get_id(), 'product_brand', array( 'fields' => 'names' ) ),
				'color'  => $product->get_meta( 'e2e_color' ),
				'stock'  => $product->get_stock_quantity(),
			) : array()
		);
		break;

	case 'product-panel':
		flexify_dashboard_e2e_out( flexify_dashboard_e2e_product_panel( (string) ( $args[1] ?? 'off' ), absint( $args[2] ?? 0 ) ) );
		break;

	case 'status-data':
		flexify_dashboard_e2e_out( flexify_dashboard_e2e_status_data( 'on' === ( $args[1] ?? '' ) ) );
		break;

	case 'order-extras':
		flexify_dashboard_e2e_out( flexify_dashboard_e2e_order_extras( (string) ( $args[1] ?? 'off' ), absint( $args[2] ?? 0 ), absint( $args[3] ?? 0 ) ) );
		break;

	case 'woo-settings':
		flexify_dashboard_e2e_out( flexify_dashboard_e2e_woo_settings( (string) ( $args[1] ?? 'off' ) ) );
		break;

	case 'teardown':
		flexify_dashboard_e2e_widgets( false );
		flexify_dashboard_e2e_woo_settings( 'off' );

		if ( class_exists( 'WooCommerce' ) ) {
			flexify_dashboard_e2e_order_extras( 'off' );
			flexify_dashboard_e2e_status_data( false );
		}
		flexify_dashboard_e2e_integrations( false );
		flexify_dashboard_e2e_whatsapp_login( false );

		$backup = get_option( FLEXIFY_DASHBOARD_E2E_BACKUP );

		if ( is_array( $backup ) ) {
			$saved = (array) ( $backup['options'] ?? array() );

			foreach ( flexify_dashboard_e2e_option_names() as $name ) {
				if ( ! array_key_exists( $name, $saved ) ) {
					delete_option( $name );
				}
			}

			foreach ( $saved as $name => $value ) {
				update_option( $name, $value );
			}

			flexify_dashboard_e2e_woo( (bool) ( $backup['woo'] ?? true ) );
			delete_option( FLEXIFY_DASHBOARD_E2E_BACKUP );
		}

		flexify_dashboard_e2e_delete_user();
		flexify_dashboard_e2e_out( array( 'ok' => true ) );
		break;

	default:
		WP_CLI::error( "Unknown command \"{$flexify_dashboard_e2e_command}\". Use setup, woo on|off or teardown." );
}
