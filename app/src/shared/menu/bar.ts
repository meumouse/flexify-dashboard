/**
 * The WordPress toolbar, as data.
 *
 * `AdminBar` (PHP) reads the nodes from `WP_Admin_Bar` and prints them as JSON in `#fd-admin-bar`, so
 * the shell draws the bar like anything else instead of moving the native one into the page. Each
 * item keeps the id and classes WordPress gave it, so a plugin that paints its own icon from CSS
 * still finds it.
 */

export const BAR_SCRIPT_ID = 'fd-admin-bar';

export type BarItem = {
	id: string;
	label: string;
	count: number | null;
	/** Set when the title is neither a label nor a count, such as an avatar. */
	html: string;
	href: string;
	target: string;
	tooltip: string;
	classes: string[];
	children: BarItem[];
};

export type Bar = { primary: BarItem[]; secondary: BarItem[] };

/** Items the shell already shows somewhere better (the user menu, the logo, the search). */
export const DROPPED_BAR_ITEMS = ['wp-admin-bar-my-account', 'wp-admin-bar-wp-logo', 'wp-admin-bar-site-name', 'wp-admin-bar-menu-toggle', 'wp-admin-bar-search'];

/**
 * Icons for the items WordPress always puts in the bar. The keys are the plugin's own icon set
 * (assets/icons) for the React shell; `BAR_BOXICONS` names the same ones in Boxicons for the Vue shell.
 */
export const BAR_ICONS: Record<string, string> = {
	'wp-admin-bar-comments': 'chat',
	'wp-admin-bar-updates': 'update',
	'wp-admin-bar-new-content': 'library_add',
	'wp-admin-bar-customize': 'palette',
	'wp-admin-bar-edit': 'edit',
	'wp-admin-bar-view': 'visibility',
};

export const BAR_BOXICONS: Record<string, string> = {
	'wp-admin-bar-comments': 'message',
	'wp-admin-bar-updates': 'refresh-cw',
	'wp-admin-bar-new-content': 'plus',
	'wp-admin-bar-customize': 'palette',
	'wp-admin-bar-edit': 'edit',
	'wp-admin-bar-view': 'eye',
};

/** The bar as printed, minus what the shell shows elsewhere; empty when the page has none. */
export const parseBar = (bar: Partial<Bar> | null | undefined): Bar => ({
	primary: (bar?.primary ?? []).filter((item) => !DROPPED_BAR_ITEMS.includes(item.id)),
	secondary: (bar?.secondary ?? []).filter((item) => !DROPPED_BAR_ITEMS.includes(item.id)),
});

/** Read and parse `#fd-admin-bar` from a document. */
export const readBar = (root: Document = document): Bar => {
	const script = root.getElementById(BAR_SCRIPT_ID);

	if (!script?.textContent) {
		return parseBar(null);
	}

	try {
		return parseBar(JSON.parse(script.textContent) as Bar);
	} catch {
		return parseBar(null);
	}
};
