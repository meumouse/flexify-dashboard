import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { query } from '@/core/api/client';
import { refreshQueries } from '@/core/queries';
import { removedIds, rowPayloads, type ApiMenuItem, type MenuRow } from '@/shared/wp/navMenu';

/**
 * Navigation menus, through the core REST routes: `menus` (the menus themselves), `menu-items` (what
 * is in them) and `menu-locations` (where the theme shows a menu).
 */

/** A menu. */
export interface NavMenu {
	id: number;
	name: string;
	/** Slugs of the theme locations the menu is shown in. */
	locations: string[];
	/** New top-level pages are added to the menu by WordPress. */
	auto_add: boolean;
}

/** A place the theme shows a menu in. */
export interface MenuLocation {
	name: string;
	description: string;
	/** Id of the menu shown there, or 0. */
	menu: number;
}

/** Something that can be added to a menu, as `wp/v2/search` answers it. */
export interface Candidate {
	id: number;
	title: string;
	url: string;
	/** `post` or `term`. */
	type: string;
	/** `page`, `post`, `category`… */
	subtype: string;
}

const KEYS = { menus: ['nav-menus'], items: (menu: number) => ['nav-menus', 'items', menu], locations: ['nav-menus', 'locations'] };

/** Every menu of the site. */
export function useMenus() {
	const { wp } = useApi();

	return useQuery({
		key: KEYS.menus,
		query: async () => (await wp.requestPage<NavMenu>(`menus${query({ per_page: 100, context: 'edit', _fields: 'id,name,locations,auto_add' })}`)).items,
	});
}

/** The items of a menu. */
export function useMenuItems(menu: MaybeRefOrGetter<number>) {
	const { wp } = useApi();

	return useQuery({
		key: () => KEYS.items(toValue(menu)),
		enabled: () => toValue(menu) > 0,
		query: async () => (await wp.requestPage<ApiMenuItem>(`menu-items${query({ menus: toValue(menu), per_page: 100, context: 'edit', orderby: 'menu_order', order: 'asc' })}`)).items,
	});
}

/** The locations of the active theme, by slug. */
export function useMenuLocations() {
	const { wp } = useApi();

	return useQuery({
		key: KEYS.locations,
		query: ({ signal }) => wp.request<Record<string, MenuLocation>>('GET', 'menu-locations', undefined, { signal }),
	});
}

/**
 * Content to add to a menu: the latest of a kind, or what a search finds.
 *
 * @param kind `page`, `post` or `category`.
 * @param search What was typed.
 */
export function useCandidates(kind: MaybeRefOrGetter<string>, search: MaybeRefOrGetter<string>) {
	const { wp } = useApi();

	return useQuery({
		key: () => ['nav-menus', 'candidates', toValue(kind), toValue(search)],
		query: async () => {
			const subtype = toValue(kind);

			return (await wp.requestPage<Candidate>(`search${query({ type: subtype === 'category' ? 'term' : 'post', subtype, search: toValue(search), per_page: 10 })}`)).items;
		},
		placeholderData: (previous) => previous,
	});
}

/** Creating, renaming and deleting menus, and storing the items of one. */
export function useMenuMutations() {
	const { wp } = useApi();
	const cache = useQueryCache();
	const refresh = () => refreshQueries(cache, KEYS.menus);

	return {
		create: useMutation({ mutation: (name: string) => wp.request<NavMenu>('POST', 'menus', { name }), onSuccess: refresh }),
		remove: useMutation({ mutation: (id: number) => wp.request('DELETE', `menus/${id}${query({ force: 'true' })}`), onSuccess: refresh }),
		/**
		 * Store a menu: its settings, then every row top to bottom — a parent has to exist before a
		 * child can name it — then what was removed. One request per row, in sequence.
		 *
		 * @returns How many rows could not be stored.
		 */
		save: useMutation({
			mutation: async ({ menu, original, rows }: { menu: NavMenu; original: MenuRow[]; rows: MenuRow[] }) => {
				await wp.request('POST', `menus/${menu.id}`, { name: menu.name, locations: menu.locations, auto_add: menu.auto_add });

				const ids = new Map<string, number>();
				let failed = 0;

				for (const row of rowPayloads(rows)) {
					const { key, id, parentKey, ...fields } = row;
					const body = { ...fields, parent: parentKey ? (ids.get(parentKey) ?? 0) : 0, menus: menu.id, status: 'publish' };

					try {
						const saved = await wp.request<{ id: number }>('POST', id ? `menu-items/${id}` : 'menu-items', body);

						ids.set(key, saved.id);
					} catch {
						failed += 1;
					}
				}

				for (const id of removedIds(original, rows)) {
					await wp.request('DELETE', `menu-items/${id}${query({ force: 'true' })}`).catch(() => (failed += 1));
				}

				return failed;
			},
			onSuccess: (_failed, { menu }) => refreshQueries(cache, KEYS.menus, KEYS.items(menu.id), KEYS.locations),
		}),
	};
}
