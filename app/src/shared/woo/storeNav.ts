import type { MenuItem } from '@/shared/menu/types';

/**
 * The store's sub-navigation: the pages of the admin menu group the current page belongs to — the
 * WooCommerce menu, Products, Analytics, Marketing… — with the pages extensions hang there. It is the
 * menu WordPress already has, read from the JSON the plugin prints, so an extension's page shows up
 * without the panel knowing about it.
 */

export interface StoreNavItem {
	id: string;
	label: string;
	url: string;
}

/** Menu groups that belong to the store: their URL or one of their pages points at WooCommerce. */
const STORE_URL = /page=(wc-|woocommerce)|post_type=(product|shop_)|wc-admin/;

/** An address without what does not tell pages apart: the hash and `fd_classic`. */
export function pageKey(url: string, base = 'https://example.test/wp-admin/'): string {
	const address = new URL(url, base);

	address.hash = '';
	address.searchParams.delete('fd_classic');
	address.searchParams.sort();

	return `${address.pathname.replace(/.*\/wp-admin\//, '')}${address.search}`;
}

/** How well a menu page matches the current address: every query argument of the page must be in it. */
function matchScore(pageUrl: string, currentUrl: string): number {
	const page = new URL(pageKey(pageUrl), 'https://example.test/wp-admin/');
	const current = new URL(pageKey(currentUrl), 'https://example.test/wp-admin/');

	if (page.pathname !== current.pathname) {
		return 0;
	}

	let score = 1;

	for (const [key, value] of page.searchParams) {
		if (current.searchParams.get(key) !== value) {
			return 0;
		}

		score += 1;
	}

	return score;
}

/**
 * The pages of the store group the current address belongs to, and which of them is current.
 *
 * @param menu The admin menu.
 * @param currentUrl The page's address.
 * @returns The group's pages and the id of the current one; no pages when the address is not in a store group.
 */
export function storeNav(menu: MenuItem[], currentUrl: string): { items: StoreNavItem[]; active: string } {
	let best: { group: MenuItem; id: string; score: number } | null = null;

	for (const group of menu) {
		if (group.type === 'separator' || !group.submenu?.length) {
			continue;
		}

		const isStore = STORE_URL.test(group.url ?? '') || group.submenu.some((page) => STORE_URL.test(page.url));

		if (!isStore) {
			continue;
		}

		for (const page of group.submenu) {
			const score = matchScore(page.url, currentUrl);

			if (score > (best?.score ?? 0)) {
				best = { group, id: page.id, score };
			}
		}
	}

	if (!best) {
		return { items: [], active: '' };
	}

	return {
		items: (best.group.submenu ?? []).filter((page) => page.name && page.url).map((page) => ({ id: page.id, label: page.name, url: page.url })),
		active: best.id,
	};
}
