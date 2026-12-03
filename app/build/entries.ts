/**
 * The entries of the build: one per admin screen, keyed by the name the PHP side knows it by.
 *
 * The value is the source file, relative to `app/src`. It is also the key the PHP side looks up
 * in the Vite manifest (`Scripts::get_base_script_path()`), so renaming a screen's entry is two
 * edits: the path here and the path returned by that screen's PHP class.
 *
 * `theme` and `analytics` are plain JavaScript that runs outside any app: one sets the colour
 * scheme before anything renders, the other records page views on the site itself.
 */
export const entries: Record<string, string> = {
	theme: 'apps/js/Theme.js',
	analytics: 'apps/js/Analytics.js',
	app: 'entries/app.ts',
	'activity-log': 'entries/activity-log.ts',
	'admin-notices': 'entries/admin-notices.ts',
	comments: 'entries/comments.ts',
	connectors: 'entries/connectors.ts',
	customers: 'entries/customers.ts',
	dashboard: 'entries/dashboard.ts',
	database: 'entries/database.ts',
	'design-system': 'entries/design-system.ts',
	'file-editor': 'entries/file-editor.ts',
	frontend: 'entries/frontend.ts',
	login: 'entries/login.ts',
	media: 'entries/media.ts',
	'menu-creator': 'entries/menu-creator.ts',
	'nav-menus': 'entries/nav-menus.ts',
	orders: 'entries/orders.ts',
	plugins: 'entries/plugins.ts',
	posts: 'entries/posts.ts',
	privacy: 'entries/privacy.ts',
	products: 'entries/products.ts',
	'role-editor': 'entries/role-editor.ts',
	settings: 'entries/settings.ts',
	'site-health': 'entries/site-health.ts',
	'site-settings': 'entries/site-settings.ts',
	'store-analytics': 'entries/store-analytics.ts',
	'store-home': 'entries/store-home.ts',
	'store-nav': 'entries/store-nav.ts',
	'store-settings': 'entries/store-settings.ts',
	'store-status': 'entries/store-status.ts',
	subscriptions: 'entries/subscriptions.ts',
	taxonomies: 'entries/taxonomies.ts',
	themes: 'entries/themes.ts',
	tools: 'entries/tools.ts',
	updates: 'entries/updates.ts',
	users: 'entries/users.ts',
};
