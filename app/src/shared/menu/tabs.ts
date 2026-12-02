import type { MenuItem } from './types';

/**
 * The destinations of the bottom tab bar on a phone.
 *
 * A tab bar holds four places at most (TailAdmin and native apps alike) plus "More", which opens the
 * whole menu. Which four depends on the site: a store wants its orders and products under the thumb,
 * a blog its posts and media. They are picked from the menu the user actually has — by the screen each
 * item opens, never by its label, which is translated and can be renamed — so a role without access
 * to a screen never gets a tab for it.
 */

export type TabDestination = {
	id: string;
	label: string;
	url: string;
	/** Boxicons name. */
	icon: string;
	notifications: number | null;
};

/** Screens worth a tab, in order of preference: the address each one opens, and its icon. */
const CANDIDATES: { match: (url: string) => boolean; icon: string }[] = [
	{ match: (url) => /(^|\/)index\.php(\?|$)/.test(url) || /\/wp-admin\/?$/.test(url), icon: 'home' },
	{ match: (url) => /page=wc-orders|post_type=shop_order/.test(url), icon: 'cart' },
	{ match: (url) => /post_type=product(&|$)/.test(url) && !/post-new/.test(url), icon: 'package' },
	{ match: (url) => /(^|\/)edit\.php(\?|$)/.test(url) && !/post_type=/.test(url), icon: 'file' },
	{ match: (url) => /(^|\/)upload\.php/.test(url), icon: 'image' },
	{ match: (url) => /(^|\/)edit-comments\.php/.test(url), icon: 'message' },
	{ match: (url) => /(^|\/)users\.php/.test(url), icon: 'user' },
];

export const MAX_TABS = 4;

/** Every link of the menu, parents and children, with the parent's notifications kept. */
const links = (menu: MenuItem[]) =>
	menu.flatMap((item) => {
		if (item.type === 'separator' || item.settings?.hidden) {
			return [];
		}

		const children = (item.submenu ?? []).filter((entry) => !entry.settings?.hidden);

		return [
			{ id: item.id, label: item.settings?.name || item.name || '', url: item.url ?? '', notifications: item.notifications ?? null },
			...children.map((entry) => ({ id: entry.id, label: entry.settings?.name || entry.name || '', url: entry.url, notifications: entry.notifications ?? null })),
		];
	});

/**
 * Pick the tab bar destinations from the menu.
 *
 * @param menu The user's admin menu (custom menu applied).
 * @returns Up to four destinations, in the order of `CANDIDATES`.
 */
export const pickTabs = (menu: MenuItem[]): TabDestination[] => {
	const all = links(menu);
	const tabs: TabDestination[] = [];

	for (const candidate of CANDIDATES) {
		const found = all.find((link) => link.url && candidate.match(link.url) && !tabs.some((tab) => tab.url === link.url));

		if (found) {
			tabs.push({ ...found, label: found.label.replace(/<[^>]*>/g, '').replace(/\s+\d+$/, '').trim(), icon: candidate.icon });
		}

		if (tabs.length === MAX_TABS) {
			break;
		}
	}

	return tabs;
};
