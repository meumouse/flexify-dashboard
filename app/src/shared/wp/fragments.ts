/**
 * What other plugins print, for reading, on the hooks of a native screen — apart from how it is
 * fetched or drawn (`Rest\ScreenFragments`).
 */

export const FRAGMENTS_PAGE = 'flexify-dashboard-fragments';

/** A part of the admin the server knows the hooks of. */
export interface FragmentRegion {
	region: 'order' | 'plugins' | 'tools' | 'updates' | 'woo-status' | 'site-health' | 'dashboard';
	/** The object the region is about: the order. */
	id?: number;
	/** The tab asked for, in a region with tabs. */
	tab?: string;
}

/** A tab, or a widget, a plugin added to the region. */
export interface FragmentTab {
	id: string;
	label: string;
}

/** What the fragments page answers with. */
export interface Fragments {
	/** Slot name → HTML, already cut down to what is for reading by the server. Only the slots something was printed in. */
	slots: Record<string, string>;
	tabs: FragmentTab[];
}

/** What a region has when no plugin prints anything in it. */
export const NO_FRAGMENTS: Fragments = { slots: {}, tabs: [] };

/**
 * The address of the fragments page for a region.
 *
 * It is not REST and cannot be: plugins register these hooks from classes they only load in an
 * admin request, and `is_admin()` is false while REST answers.
 *
 * @param adminUrl The site's `wp-admin/` address.
 * @param nonce The REST nonce of the signed-in user.
 * @param target The region.
 */
export function buildFragmentsUrl(adminUrl: string, nonce: string, target: FragmentRegion): string {
	const url = new URL(`${adminUrl}admin.php`);

	url.searchParams.set('page', FRAGMENTS_PAGE);
	url.searchParams.set('_wpnonce', nonce);
	url.searchParams.set('region', target.region);

	if (target.id) {
		url.searchParams.set('id', String(target.id));
	}

	if (target.tab) {
		url.searchParams.set('tab', target.tab);
	}

	return url.toString();
}

/**
 * Check what the fragments page answered. An error page or a login redirect arrives as something
 * that is not the payload, and then the screen simply has nothing added to it.
 */
export function readFragments(body: unknown): Fragments {
	const payload = body as Partial<Fragments> | null;

	if (!payload || typeof payload !== 'object' || !payload.slots || typeof payload.slots !== 'object' || Array.isArray(payload.slots)) {
		return NO_FRAGMENTS;
	}

	return {
		slots: Object.fromEntries(Object.entries(payload.slots).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '')),
		tabs: Array.isArray(payload.tabs) ? payload.tabs.filter((tab) => tab && typeof tab.id === 'string' && typeof tab.label === 'string') : [],
	};
}
