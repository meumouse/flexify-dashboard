/**
 * Which wp-admin addresses the shell may show without loading a document.
 *
 * This is a first, cheap answer, taken before any request: it only says an address *may* be a screen
 * of the panel. The server has the last word — the address is asked for the screen as data, and
 * anything but that data (the screen is switched off, the user may not see it, a plugin took the
 * page) sends the browser there with a normal page load. So a rule that is too generous costs one
 * wasted request, and a rule that is too strict only costs the page load there was before.
 *
 * No framework and no DOM here: the rules are data and the resolver is a pure function.
 */

/** A screen the shell can host, and the address it lives at. */
export interface ScreenRule {
	/**
	 * Name of the screen, as in `build/entries.ts` and `app/src/screens/<name>.ts`. For a file
	 * several screens share it is the likeliest one: the server names the screen it answers with.
	 */
	name: string;
	/** File under `wp-admin/`, e.g. `users.php`. */
	file: string;
	/** For `admin.php`: the value of `page`. */
	page?: string;
}

/**
 * Arguments that mean the request is something else than showing a screen: the native screen asked
 * for by name, an action on a row, a signed link, a file download.
 */
const NOT_A_SCREEN = ['fd_classic', 'action', 'action2', '_wpnonce', 'download', 'noheader', 'import'];

/** The screens hosted so far. A screen joins when its module reads everything it starts from at mount. */
export const HOSTED_SCREENS: ScreenRule[] = [
	{ name: 'users', file: 'users.php' },
	// WordPress's own "Add user" address, which the server answers with the list and its dialog open.
	{ name: 'users', file: 'user-new.php' },
	{ name: 'users', file: 'profile.php' },
	{ name: 'users', file: 'user-edit.php' },
	{ name: 'media', file: 'upload.php' },
	{ name: 'comments', file: 'edit-comments.php' },
	{ name: 'dashboard', file: 'index.php' },
	// Every post type but the store's; the server names the screen, and a product list is not this one.
	{ name: 'posts', file: 'edit.php' },
	{ name: 'taxonomies', file: 'edit-tags.php' },
	// WordPress's own "Edit term" address, answered with the list and the term open.
	{ name: 'taxonomies', file: 'term.php' },
	{ name: 'site-settings', file: 'options-general.php' },
	{ name: 'site-settings', file: 'options-writing.php' },
	{ name: 'site-settings', file: 'options-reading.php' },
	{ name: 'site-settings', file: 'options-discussion.php' },
	{ name: 'site-settings', file: 'options-media.php' },
	{ name: 'site-settings', file: 'options-permalink.php' },
	{ name: 'site-settings', file: 'options-privacy.php' },
	{ name: 'site-settings', file: 'privacy-policy-guide.php' },
	{ name: 'connectors', file: 'options-connectors.php' },
	{ name: 'tools', file: 'tools.php' },
	{ name: 'tools', file: 'import.php' },
	{ name: 'tools', file: 'export.php' },
	{ name: 'site-health', file: 'site-health.php' },
	{ name: 'privacy', file: 'export-personal-data.php' },
	{ name: 'privacy', file: 'erase-personal-data.php' },
	{ name: 'updates', file: 'update-core.php' },
	{ name: 'themes', file: 'themes.php' },
	// WordPress's own "Add theme" address, answered with the list and the search open.
	{ name: 'themes', file: 'theme-install.php' },
	{ name: 'file-editor', file: 'theme-editor.php' },
	{ name: 'file-editor', file: 'plugin-editor.php' },
	{ name: 'nav-menus', file: 'nav-menus.php' },
	{ name: 'plugins', file: 'admin.php', page: 'plugin-manager' },
	// The panel's own pages.
	{ name: 'settings', file: 'admin.php', page: 'flexify-dashboard-settings' },
	{ name: 'menu-creator', file: 'admin.php', page: 'flexify-dashboard-menucreator' },
	{ name: 'admin-notices', file: 'admin.php', page: 'flexify-dashboard-admin-notices' },
	{ name: 'activity-log', file: 'admin.php', page: 'flexify-dashboard-activity-log' },
	{ name: 'database', file: 'admin.php', page: 'flexify-dashboard-database-explorer' },
	{ name: 'role-editor', file: 'admin.php', page: 'flexify-dashboard-role-editor' },
	{ name: 'design-system', file: 'admin.php', page: 'flexify-dashboard-design-system' },
	// The store. Products and legacy orders live at edit.php, already above: the server tells them
	// from posts. One wc-admin address is the home, analytics, customers and more, told apart by `path`.
	// The catalog views WooCommerce registers as pages of the products menu. Categories, tags, brands
	// and coupons live at edit-tags.php and edit.php, above, and the server names the screen there too.
	{ name: 'products', file: 'edit.php', page: 'product_attributes' },
	{ name: 'products', file: 'edit.php', page: 'product-reviews' },
	{ name: 'products', file: 'edit.php', page: 'product_importer' },
	{ name: 'products', file: 'edit.php', page: 'product_exporter' },
	{ name: 'orders', file: 'admin.php', page: 'wc-orders' },
	// WooCommerce Subscriptions lists its order type at its own page of the orders screen.
	{ name: 'subscriptions', file: 'admin.php', page: 'wc-orders--shop_subscription' },
	{ name: 'store-home', file: 'admin.php', page: 'wc-admin' },
	{ name: 'store-settings', file: 'admin.php', page: 'wc-settings' },
	{ name: 'store-status', file: 'admin.php', page: 'wc-status' },
	// WooCommerce's legacy reports and extensions addresses, answered with where they went.
	{ name: 'store-analytics', file: 'admin.php', page: 'wc-reports' },
	{ name: 'store-home', file: 'admin.php', page: 'wc-addons' },
];

/**
 * The screen an address may belong to.
 *
 * @param address The address, absolute or relative to the current one.
 * @param adminUrl The site's `wp-admin/` URL, e.g. `https://site.test/wp-admin/`.
 * @param rules The screens that can be hosted (default: {@link HOSTED_SCREENS}).
 * @returns The rule, or `null` when the address must be loaded as a page.
 */
export function resolveScreen(address: string, adminUrl: string, rules: ScreenRule[] = HOSTED_SCREENS): ScreenRule | null {
	let url: URL;
	let admin: URL;

	try {
		admin = new URL(adminUrl);
		url = new URL(address, admin);
	} catch {
		return null;
	}

	const base = admin.pathname.endsWith('/') ? admin.pathname : `${admin.pathname}/`;

	if (url.origin !== admin.origin || !url.pathname.startsWith(base)) {
		return null;
	}

	if (NOT_A_SCREEN.some((argument) => url.searchParams.has(argument))) {
		return null;
	}

	// `wp-admin/` alone is the dashboard, served by index.php.
	const file = url.pathname.slice(base.length) || 'index.php';
	const page = url.searchParams.get('page') ?? undefined;

	return rules.find((rule) => rule.file === file && rule.page === page) ?? null;
}

/**
 * What identifies the document a screen would be loaded from: the address without its fragment.
 * Two addresses with the same key are the same screen, and the fragment is the route inside it.
 *
 * @param address An absolute address.
 */
export function screenKey(address: string): string {
	const url = new URL(address);

	return `${url.pathname}${url.search}`;
}
