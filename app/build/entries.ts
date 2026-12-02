/**
 * The entries of the build: one per admin screen, keyed by the name the PHP side knows it by.
 *
 * The value is the source file, relative to `app/src`. It is also the key the PHP side looks up
 * in the Vite manifest (`Scripts::get_base_script_path()`), so moving a screen from React to Vue
 * is two edits: the path here and the path returned by that screen's PHP class.
 *
 * `theme` and `analytics` are plain JavaScript that runs outside any app: one sets the colour
 * scheme before anything renders, the other records page views on the site itself.
 */
export const entries: Record<string, string> = {
	theme: 'apps/js/Theme.js',
	analytics: 'apps/js/Analytics.js',
	app: 'entries/app.ts',
	'activity-log': 'react/main/activity-log.tsx',
	'admin-notices': 'react/main/admin-notices.tsx',
	comments: 'entries/comments.ts',
	dashboard: 'entries/dashboard.ts',
	database: 'react/main/database.tsx',
	'design-system': 'entries/design-system.ts',
	frontend: 'react/main/frontend.tsx',
	login: 'react/main/login.tsx',
	media: 'entries/media.ts',
	'menu-creator': 'react/main/menu-creator.tsx',
	orders: 'entries/orders.ts',
	plugins: 'react/main/plugins.tsx',
	posts: 'entries/posts.ts',
	products: 'entries/products.ts',
	'role-editor': 'react/main/role-editor.tsx',
	settings: 'react/main/settings.tsx',
	users: 'react/main/users.tsx',
};
