import type { ActivePlugin, CurrentUser, PluginSettings, WpData } from '@/shared/wp/types';
import { readScreenLayouts } from '@/shared/wp/screenLayout';

/**
 * Read the data attributes the plugin prints on the admin script tags.
 *
 * The main tag (`#fd-script`) carries the site and user data; each page may print a
 * second tag with its own payload (for example `#fd-woocommerce-script`).
 */

const json = <T>(tag: Element | null, attribute: string, fallback: T): T => {
	const value = tag?.getAttribute(attribute);

	if (!value) {
		return fallback;
	}

	try {
		return JSON.parse(value) as T;
	} catch {
		return fallback;
	}
};

const bool = (tag: Element | null, attribute: string, fallback = false): boolean => {
	const value = tag?.getAttribute(attribute);

	if (value === null || value === undefined) {
		return fallback;
	}

	return value === 'true' || value === '1';
};

const text = (tag: Element | null, attribute: string, fallback = ''): string => tag?.getAttribute(attribute) ?? fallback;

/**
 * Attributes of the page script tag that hold JSON payloads, keyed by the name used in `page`.
 */
const PAGE_PAYLOADS: Record<string, string> = {
	woocommerce: 'woocommerce-data',
	dashboard: 'dashboard-data',
	postStatuses: 'post_statuses',
	postTypes: 'post_types',
	mimeTypes: 'mime_types',
	plugins: 'plugins',
};

/** The site and user data of the main tag: everything of {@link WpData} but the page payload. */
export type WpMainData = Omit<WpData, 'page'>;

/**
 * Read the site and user data of the main tag.
 *
 * Meant to run once per document: the capability map is dropped from the DOM after it is read, so a
 * second read would come back without it.
 *
 * @param main The main script tag, or `null` when the page has none.
 */
export const readMainData = (main: Element | null): WpMainData => {
	const currentUser = json<CurrentUser | null>(main, 'current-user', null);
	const allcaps = json<Record<string, boolean> | null>(main, 'user-allcaps', null);

	if (allcaps) {
		// The capability map is only needed once; drop it from the DOM after reading.
		main?.removeAttribute('user-allcaps');
	}

	return {
		pluginBase: text(main, 'plugin-base'),
		restBase: text(main, 'rest-base'),
		restNonce: text(main, 'rest-nonce'),
		adminUrl: text(main, 'admin-url'),
		loginUrl: text(main, 'login-url'),
		siteUrl: text(main, 'site-url'),
		userId: Number.parseInt(text(main, 'user-id', '0'), 10) || 0,
		userName: text(main, 'user-name'),
		userEmail: text(main, 'user-email'),
		userRoles: json<string[]>(main, 'user-roles', []),
		canManageOptions: bool(main, 'can-manage-options'),
		currentUser: currentUser && allcaps ? { ...currentUser, allcaps } : currentUser,
		settings: json<PluginSettings>(main, 'flexify-dashboard-settings', {}),
		activePlugins: json<ActivePlugin[]>(main, 'active-plugins', []),
		screenLayout: readScreenLayouts(json<unknown>(main, 'screen-layout', {})),
	};
};

/**
 * Read the page payloads of one or more tags, the later ones winning.
 *
 * The main tag carries post types and statuses for every screen; a page tag may narrow them to what
 * that screen is about, so it goes last.
 *
 * @param tags The tags to read, in order; missing ones are skipped.
 */
export const readPageData = (tags: (Element | null)[]): Record<string, unknown> => {
	const pageData: Record<string, unknown> = {};

	tags.forEach((tag) => {
		if (!tag) {
			return;
		}

		Object.entries(PAGE_PAYLOADS).forEach(([key, attribute]) => {
			const value = json<unknown>(tag, attribute, null);

			if (value !== null) {
				pageData[key] = value;
			}
		});

		if (tag.hasAttribute('supports_categories')) {
			pageData.supportsCategories = bool(tag, 'supports_categories');
		}

		if (tag.hasAttribute('supports_tags')) {
			pageData.supportsTags = bool(tag, 'supports_tags');
		}

		if (tag.hasAttribute('modern_editor')) {
			pageData.modernEditor = bool(tag, 'modern_editor');
		}
	});

	return pageData;
};

export const readWpData = (mainSelector = '#fd-script', pageSelector?: string): WpData => {
	const main = typeof document === 'undefined' ? null : document.querySelector(mainSelector);
	const page = pageSelector && typeof document !== 'undefined' ? document.querySelector(pageSelector) : null;

	return { ...readMainData(main), page: readPageData([main, page]) };
};
