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
	/** Name of the screen, as in `build/entries.ts` and `app/src/screens/<name>.ts`. */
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
const NOT_A_SCREEN = ['fd_classic', 'action', 'action2', '_wpnonce', 'download', 'noheader'];

/** The screens hosted so far. A screen joins when its module reads everything it starts from at mount. */
export const HOSTED_SCREENS: ScreenRule[] = [
	{ name: 'users', file: 'users.php' },
	// WordPress's own "Add user" address, which the server answers with the list and its dialog open.
	{ name: 'users', file: 'user-new.php' },
	{ name: 'media', file: 'upload.php' },
	{ name: 'comments', file: 'edit-comments.php' },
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
