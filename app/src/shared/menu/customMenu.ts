import { applyDirectMatches } from '@/shared/menu/active';
import type { MenuItem } from '@/shared/menu/types';

/**
 * The custom menu a site may publish (post type `flexify-dashboard-menus`), and how it meets the
 * native one: which published menu applies to the user, how it is cached per user, and how it is
 * reconciled with the menu WordPress has now. Shared by the React and Vue shells.
 */

export const CACHE_MAX_AGE = 60 * 60 * 1000;
export const NO_MENUS = 'no_menus';

export type RemoteMenu = {
	meta?: {
		menu_items?: MenuItem[];
		menu_settings?: {
			applies_to_everyone?: boolean;
			includes?: { type: string; id?: number; value?: string }[];
			excludes?: { type: string; id?: number; value?: string }[];
		};
	};
};

export const readCache = (key: string): MenuItem[] | typeof NO_MENUS | null => {
	try {
		const raw = window.localStorage.getItem(key);

		if (!raw) {
			return null;
		}

		const parsed = JSON.parse(raw) as { value: MenuItem[] | typeof NO_MENUS; timestamp: number };

		if (Date.now() - parsed.timestamp > CACHE_MAX_AGE) {
			window.localStorage.removeItem(key);

			return null;
		}

		return parsed.value;
	} catch {
		window.localStorage.removeItem(key);

		return null;
	}
};

export const writeCache = (key: string, value: MenuItem[] | typeof NO_MENUS) => {
	try {
		window.localStorage.setItem(key, JSON.stringify({ value, timestamp: Date.now() }));
	} catch {
		// Storage can be unavailable; the menu simply gets parsed again next time.
	}
};

/**
 * Pick the published menu that targets this user, by role or by user id.
 */
export const matchMenuForUser = (menus: RemoteMenu[], userId: number, roles: string[]): MenuItem[] | null => {
	for (const remote of menus) {
		const items = remote.meta?.menu_items;
		const settings = remote.meta?.menu_settings;

		if (!Array.isArray(items) || !items.length) {
			continue;
		}

		if (settings?.applies_to_everyone) {
			return items;
		}

		const includes = settings?.includes ?? [];
		const excludes = settings?.excludes ?? [];

		const matchedUser = includes.some((entry) => entry.type === 'user' && entry.id === userId);
		const matchedRole = includes.some((entry) => entry.type === 'role' && roles.includes(String(entry.value)));
		const excludedUser = excludes.some((entry) => entry.type === 'user' && entry.id === userId);
		const excludedRole = excludes.some((entry) => entry.type === 'role' && roles.includes(String(entry.value)));

		if ((matchedUser || matchedRole) && !excludedUser && !excludedRole) {
			return items;
		}
	}

	return null;
};

/**
 * Drop items the site no longer has and append the ones it gained, so a cached custom menu
 * never hides a plugin that was installed since.
 */
export const reconcileMenu = (custom: MenuItem[], native: MenuItem[]): MenuItem[] => {
	const nativeById = new Map(native.map((item) => [item.id, item]));
	const kept = custom.filter((item) => item.custom || nativeById.has(item.id));

	const merged = kept.map((item) => {
		const source = nativeById.get(item.id);

		if (!source) {
			return item;
		}

		const customSub = item.submenu ?? [];
		const nativeSub = source.submenu ?? [];
		const customSubIds = new Set(customSub.map((entry) => entry.id));

		return {
			...source,
			...item,
			notifications: source.notifications,
			submenu: [...customSub.filter((entry) => entry.custom || nativeSub.some((native) => native.id === entry.id)), ...nativeSub.filter((entry) => !customSubIds.has(entry.id))],
		};
	});

	const keptIds = new Set(merged.map((item) => item.id));

	return applyDirectMatches([...merged, ...native.filter((item) => !keptIds.has(item.id) && item.type !== 'separator')]);
};
