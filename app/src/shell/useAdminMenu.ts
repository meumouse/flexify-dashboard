import { computed, ref } from 'vue';
import { useNamespace } from '@/core/api';
import { useSessionStore } from '@/stores/session';
import { NO_MENUS, matchMenuForUser, readCache, reconcileMenu, writeCache, type RemoteMenu } from '@/shared/menu/customMenu';
import { menuFromPayload, readAdminMenu } from '@/shared/menu/read';
import type { MenuItem, MenuPayloadItem } from '@/shared/menu/types';

/**
 * The admin menu: the native one the plugin printed into the page (first paint, no request), then
 * the custom menu the site may have published for this user, cached per user so later screens draw
 * it at once. The rules for picking and reconciling a custom menu live in `@/shared/menu/customMenu`.
 */

const menu = ref<MenuItem[]>([]);
const loading = ref(true);
let loaded = false;

/**
 * @param payload The native menu, when it did not come printed on the page.
 */
async function load(payload?: MenuPayloadItem[]): Promise<void> {
	loaded = true;

	const session = useSessionStore();
	const native = payload ? menuFromPayload(payload) : readAdminMenu();
	const cacheKey = `flexify_dashboard_menu_${session.user.id}_${(session.settings as { menu_cache_key?: string }).menu_cache_key ?? ''}`;
	const cached = readCache(cacheKey);

	menu.value = native;

	if (cached === NO_MENUS || (Array.isArray(cached) && !cached.length)) {
		loading.value = false;

		return;
	}

	if (Array.isArray(cached)) {
		menu.value = reconcileMenu(cached, native);
		loading.value = false;

		return;
	}

	try {
		const published = await useNamespace('wp/v2').request<RemoteMenu[]>('GET', 'flexify-dashboard-menus?per_page=100&status=publish', undefined, { priority: 'low' });
		const custom = matchMenuForUser(published ?? [], session.user.id, session.user.roles);

		writeCache(cacheKey, custom ?? NO_MENUS);

		if (custom) {
			menu.value = reconcileMenu(custom, native);
		}
	} catch {
		// Without the custom menu the native one stays: a missing route must not leave the user without navigation.
	} finally {
		loading.value = false;
	}
}

/**
 * The menu the sidebar, the drawer and the tab bar share: hidden items dropped, and a submenu open or
 * closed by the user's toggle.
 */
export function useAdminMenu() {
	if (!loaded) {
		void load();
	}

	const open = ref<Record<string, boolean>>({});

	const visible = computed<MenuItem[]>(() =>
		menu.value
			.filter((item) => !item.settings?.hidden)
			.map((item) => ({ ...item, open: open.value[item.id] ?? false, submenu: item.submenu?.filter((entry) => !entry.settings?.hidden) })),
	);

	/** Open or close the submenu of an item. */
	function toggleOpen(id: string): void {
		open.value = { ...open.value, [id]: !open.value[id] };
	}

	return { menu: visible, loading, toggleOpen };
}

/**
 * Draw the menu again from a newer copy: the one sent with a screen the shell showed without a page
 * load. The counters and the current item are that request's, as they would be after a page load.
 *
 * @param payload The native menu as the PHP builds it.
 */
export function refreshAdminMenu(payload: MenuPayloadItem[]): void {
	void load(payload);
}

/** Forget the loaded menu, so a test can print a different page. */
export function resetAdminMenu(): void {
	menu.value = [];
	loading.value = true;
	loaded = false;
}
