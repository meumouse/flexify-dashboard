import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRest, useWpData } from '@/react/app/WpDataProvider';
import { NO_MENUS, matchMenuForUser, readCache, reconcileMenu, writeCache, type RemoteMenu } from '@/shared/menu/customMenu';
import { readAdminMenu } from '@/shared/menu/read';
import type { MenuItem } from '@/shared/menu/types';

/**
 * Loads the admin menu: the native one the plugin printed into the page, then the custom menu
 * the site may have published for this user. The result is cached per user so later screens
 * render at once.
 */

export { reconcileMenu } from '@/shared/menu/customMenu';

export const useAdminMenu = () => {
	const { userId, userRoles, settings } = useWpData();
	const rest = useRest();

	const [nativeMenu, setNativeMenu] = useState<MenuItem[]>([]);
	const [menu, setMenu] = useState<MenuItem[]>([]);
	const [loading, setLoading] = useState(true);

	const cacheKey = `flexify_dashboard_menu_${userId}_${(settings as { menu_cache_key?: string }).menu_cache_key ?? ''}`;

	useEffect(() => {
		const native = readAdminMenu();

		setNativeMenu(native);

		const cached = readCache(cacheKey);

		if (cached === NO_MENUS || (Array.isArray(cached) && !cached.length)) {
			setMenu(native);
			setLoading(false);

			return;
		}

		if (Array.isArray(cached)) {
			setMenu(reconcileMenu(cached, native));
			setLoading(false);

			return;
		}

		let active = true;

		rest
			.list<RemoteMenu>('wp/v2/flexify-dashboard-menus', { per_page: 100, status: 'publish' })
			.then((response) => {
				if (!active) {
					return;
				}

				const custom = matchMenuForUser(response.data ?? [], userId, userRoles);

				if (custom) {
					writeCache(cacheKey, custom);
					setMenu(reconcileMenu(custom, native));
				} else {
					writeCache(cacheKey, NO_MENUS);
					setMenu(native);
				}
			})
			.catch(() => {
				if (active) {
					setMenu(native);
				}
			})
			.finally(() => {
				if (active) {
					setLoading(false);
				}
			});

		return () => {
			active = false;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [cacheKey]);

	/** Open or close the submenu of an item. */
	const toggleOpen = useCallback((id: string) => setMenu((current) => current.map((item) => (item.id === id ? { ...item, open: !item.open } : item))), []);

	const visibleMenu = useMemo(
		() =>
			menu
				.filter((item) => !item.settings?.hidden)
				.map((item) => ({ ...item, open: item.open ?? false, submenu: item.submenu?.filter((entry) => !entry.settings?.hidden) })),
		[menu]
	);

	return { menu: visibleMenu, nativeMenu, loading, toggleOpen };
};
