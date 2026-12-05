<?php
/**
 * Coverage matrix of the wp-admin screens.
 *
 * Every PHP file at the root of wp-admin must be classified here: replaced by a screen of the panel,
 * left native on purpose, waiting for a phase of docs/planejamento-wordpress-completo.md, or not a
 * screen at all. A WordPress release that adds a screen (7.0 added Fonts and Connectors) makes this
 * fail instead of going unnoticed.
 *
 * Usage: wp eval-file wp-content/plugins/flexify-dashboard/tests/integration/wordpress-coverage.php
 * Reads the file system and the class map; changes nothing.
 */

defined( 'ABSPATH' ) || exit;

$pages = 'MeuMouse\\Flexify_Dashboard\\Pages\\';

// Replaced by a screen of the panel: file => class that takes it over.
$taken = array(
	'index.php'          => $pages . 'CustomDashboardPage',
	'edit.php'           => $pages . 'PostsList',
	'upload.php'         => $pages . 'CustomMediaPage',
	'media-new.php'      => $pages . 'CustomMediaPage',
	'edit-comments.php'  => $pages . 'CustomCommentsPage',
	'users.php'          => $pages . 'CustomUsersPage',
	'user-edit.php'      => $pages . 'CustomUsersPage',
	'profile.php'        => $pages . 'CustomUsersPage',
	'user-new.php'       => $pages . 'CustomUsersPage',
	'plugins.php'        => $pages . 'CustomPluginsPage',
	'plugin-install.php' => $pages . 'CustomPluginsPage',

	'options-general.php' => $pages . 'SiteSettingsPage',
	'options-writing.php' => $pages . 'SiteSettingsPage',
	'options-reading.php' => $pages . 'SiteSettingsPage',

	'options-discussion.php'   => $pages . 'SiteSettingsPage',
	'options-media.php'        => $pages . 'SiteSettingsPage',
	'options-permalink.php'    => $pages . 'SiteSettingsPage',
	'options-privacy.php'      => $pages . 'SiteSettingsPage',
	'privacy-policy-guide.php' => $pages . 'SiteSettingsPage',

	'options-connectors.php' => $pages . 'ConnectorsPage',

	'edit-tags.php' => $pages . 'TaxonomiesPage',
	'term.php'      => $pages . 'TaxonomiesPage',

	'revision.php' => $pages . 'ContentRedirects',
	'comment.php'  => $pages . 'ContentRedirects',

	'themes.php'        => $pages . 'ThemesPage',
	'theme-install.php' => $pages . 'ThemesPage',

	'site-health.php' => $pages . 'SiteHealthPage',

	'tools.php'  => $pages . 'ToolsPage',
	'import.php' => $pages . 'ToolsPage',
	'export.php' => $pages . 'ToolsPage',

	'export-personal-data.php' => $pages . 'PrivacyRequestsPage',
	'erase-personal-data.php'  => $pages . 'PrivacyRequestsPage',

	'update-core.php' => $pages . 'UpdatesPage',

	'nav-menus.php' => $pages . 'NavMenusPage',

	'theme-editor.php'  => $pages . 'FileEditorPage',
	'plugin-editor.php' => $pages . 'FileEditorPage',
);

// Waiting for a phase of the plan: file => phase.
$pending = array(
);

// Native on purpose (section 6 of the plan): file => why.
$native = array(
	'post.php'                  => 'WP2: the block editor stays; a blog post without blocks is sent to the panel editor',
	'post-new.php'              => 'WP2: the block editor stays; a new blog post is sent to the panel editor',
	'site-editor.php'           => 'WP3: an editor',
	'font-library.php'          => 'WP3: core React screen',
	'customize.php'             => 'WP3: an editor',
	'custom-header.php'         => 'WP3: opens the Customizer',
	'custom-background.php'     => 'WP3: opens the Customizer',
	'widgets.php'               => 'WP3: an editor',
	'link-manager.php'          => 'WP8: off in core since 3.5',
	'link-add.php'              => 'WP8',
	'link.php'                  => 'WP8',
	'my-sites.php'              => 'WP6: multisite',
	'network.php'               => 'WP6: multisite',
	'ms-delete-site.php'        => 'WP6: multisite',
	'authorize-application.php' => 'a consent flow, not a management screen',
	'update.php'                => 'runs an install or update and reports it',
	'upgrade.php'               => 'database upgrade',
	'media.php'                 => 'legacy attachment edit, redirects',
	'press-this.php'            => 'legacy',
	'about.php'                 => 'static',
	'credits.php'               => 'static',
	'freedoms.php'              => 'static',
	'privacy.php'               => 'static',
	'contribute.php'            => 'static',
);

// Not screens: bootstrap, includes, endpoints and legacy redirects.
$internal = array(
	'admin.php', 'admin-ajax.php', 'admin-post.php', 'admin-header.php', 'admin-footer.php', 'admin-functions.php',
	'async-upload.php', 'media-upload.php', 'load-scripts.php', 'load-styles.php', 'menu.php', 'menu-header.php',
	'edit-form-advanced.php', 'edit-form-blocks.php', 'edit-form-comment.php', 'edit-link-form.php', 'edit-tag-form.php',
	'widgets-form.php', 'widgets-form-blocks.php', 'options.php', 'options-head.php', 'site-health-info.php',
	'install.php', 'install-helper.php', 'setup-config.php', 'upgrade-functions.php', 'link-parse-opml.php', 'moderation.php',
	'ms-admin.php', 'ms-edit.php', 'ms-options.php', 'ms-sites.php', 'ms-themes.php', 'ms-upgrade-network.php', 'ms-users.php',
);

$known = array_merge( array_keys( $taken ), array_keys( $pending ), array_keys( $native ), $internal );
$files = array_map( 'basename', glob( ABSPATH . 'wp-admin/*.php' ) );
$failures = array();

foreach ( array_diff( $files, $known ) as $file ) {
	$failures[] = "wp-admin/{$file} is not classified: a screen WordPress added?";
}

foreach ( array_diff( $known, $files ) as $file ) {
	$failures[] = "wp-admin/{$file} is classified but no longer exists.";
}

foreach ( array_count_values( $known ) as $file => $count ) {
	if ( $count > 1 ) {
		$failures[] = "wp-admin/{$file} is classified {$count} times.";
	}
}

foreach ( $taken as $file => $class ) {
	if ( ! class_exists( $class ) ) {
		$failures[] = "wp-admin/{$file} is said to be replaced by {$class}, which does not exist.";
	}
}

printf(
	"WordPress %s: %d files, %d replaced, %d native by decision, %d pending, %d not screens.\n",
	get_bloginfo( 'version' ),
	count( $files ),
	count( $taken ),
	count( $native ),
	count( $pending ),
	count( $internal )
);

asort( $pending );

foreach ( $pending as $file => $phase ) {
	printf( "  pending (phase %d): %s\n", $phase, $file );
}

if ( $failures ) {
	foreach ( $failures as $failure ) {
		echo "FAIL {$failure}\n";
	}

	exit( 1 );
}

echo "OK\n";
