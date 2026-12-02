import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { query } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import type { MenuItem } from '@/shared/menu/types';
import type { MenuSettings } from './audience';
import { refreshQueries } from '@/core/queries';

/**
 * Custom admin menus: posts of a type of their own (`wp/v2/flexify-dashboard-menus`) whose meta holds
 * the items (`menu_items`) and who they are for (`menu_settings`).
 */

/** Route of the menus, relative to `wp/v2`. */
export const MENUS_ROUTE = 'flexify-dashboard-menus';

/** A menu as `context=edit` returns it. */
export interface CustomMenu {
	id: number;
	title: { rendered: string; raw?: string };
	status: string;
	modified: string;
	meta?: {
		menu_items?: MenuItem[];
		menu_settings?: MenuSettings;
	};
}

/** The filters of the list of menus, as the address holds them. */
export interface MenusParams {
	search: string;
	page: number;
	per_page: number;
}

const keys = {
	root: ['menus'],
	list: (params: MenusParams) => ['menus', 'list', { ...params }],
	menu: (id: number) => ['menus', 'menu', id],
};

/**
 * One page of menus, drafts included. The page on screen stays while the next one loads.
 *
 * @param params The filters.
 */
export function useMenuList(params: MaybeRefOrGetter<MenusParams>) {
	const { wp } = useApi();

	return useQuery({
		key: () => keys.list(toValue(params)),
		placeholderData: (previous) => previous,
		query: () => wp.requestPage<CustomMenu>(`${MENUS_ROUTE}${query({ context: 'edit', status: 'publish,draft', ...toValue(params) })}`),
	});
}

/**
 * One menu.
 *
 * @param id Its id; nothing is asked while it is null.
 */
export function useMenu(id: MaybeRefOrGetter<number | null>) {
	const { wp } = useApi();

	return useQuery({
		key: () => keys.menu(toValue(id) ?? 0),
		enabled: () => Boolean(toValue(id)),
		query: ({ signal }) => wp.request<CustomMenu>('GET', `${MENUS_ROUTE}/${toValue(id)}?context=edit`, undefined, { signal }),
	});
}

/** Create, save and delete menus, and make a change reach everyone at once. */
export function useMenuMutations() {
	const { wp, panel } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();
	const fail = (error: unknown) => toasts.error(errorMessage(error));
	const refresh = () => refreshQueries(cache, keys.root);

	const save = useMutation({
		mutation: ({ id, data }: { id?: number; data: Record<string, unknown> }) => wp.request<CustomMenu>('POST', id ? `${MENUS_ROUTE}/${id}?context=edit` : `${MENUS_ROUTE}?context=edit`, data),
		onSuccess: (_menu, { id }) => {
			toasts.success(id ? __('Menu saved') : __('Menu created'));
			refresh();
		},
		onError: fail,
	});

	const remove = useMutation({
		mutation: (id: number) => wp.request('DELETE', `${MENUS_ROUTE}/${id}?force=true`),
		onSuccess: () => {
			toasts.success(__('Menu deleted'));
			refresh();
		},
		onError: fail,
	});

	/**
	 * The menu each person sees is cached in their browser under a key. Changing a menu that is
	 * already published only reaches people once that key changes.
	 */
	const flushCache = useMutation({
		mutation: () => panel.request('POST', 'menu-cache/rotate'),
		onSuccess: () => toasts.success(__('Everyone will see the new menu now')),
		onError: fail,
	});

	return { save, remove, flushCache };
}
