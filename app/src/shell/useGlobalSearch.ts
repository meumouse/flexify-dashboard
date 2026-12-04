import { computed, ref, watch, type Ref } from 'vue';
import { useNamespace } from '@/core/api';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import { useSessionStore } from '@/stores/session';
import { inSearch, parseCommandSyntax } from '@/shared/menu/commands';
import type { MenuItem } from '@/shared/menu/types';
import type { CommandGroup, CommandItem } from '@/ui/CommandPalette.vue';
import { useColorScheme } from './useColorScheme';

/**
 * The search behind ⌘K: the menu, the content the user can reach over REST, and a few quick actions.
 *
 * A prefix narrows it to one kind (`>post`, `@user`, `#category`, `!action`, see `COMMAND_PATTERNS`).
 * REST searches wait for the typing to pause and only the latest one is drawn, so a slow answer to an
 * old query never replaces the results of the current one.
 */

const DEBOUNCE = 300;
const PER_TYPE = 5;

type Endpoint = { name: string; slug: string; route: string };

type RestEntry = { id: number; link?: string; status?: string; title?: { rendered?: string }; name?: string; slug?: string };

export function useGlobalSearch(menu: Ref<MenuItem[]>) {
	const session = useSessionStore();
	const wp = useNamespace('wp/v2');
	const { isDark, forced, setColorScheme } = useColorScheme();

	const query = ref('');
	const loading = ref(false);
	const remote = ref<Record<string, CommandItem[]>>({});
	const parsed = computed(() => parseCommandSyntax(query.value));

	const endpoints = computed<Endpoint[]>(() => {
		const types = (session.settings as { search_post_types?: { name: string; slug: string; rest_base: string }[] }).search_post_types;
		const list: Endpoint[] = Array.isArray(types) && types.length
			? types.map((type) => ({ name: type.name, slug: type.slug, route: type.rest_base.replace(/^wp\/v2\//, '') }))
			: [
					{ name: __('Posts'), slug: 'post', route: 'posts' },
					{ name: __('Pages'), slug: 'page', route: 'pages' },
				];

		list.push({ name: __('Categories'), slug: 'category', route: 'categories' });

		if (session.can('list_users') || session.can('manage_options')) {
			list.push({ name: __('Users'), slug: 'user', route: 'users' });
		}

		return list;
	});

	const menuMatches = computed<CommandItem[]>(() => {
		const term = parsed.value.cleanQuery;

		if (!term || parsed.value.filter) {
			return [];
		}

		return menu.value.flatMap((parent) => {
			if (parent.type === 'separator') {
				return [];
			}

			const parentName = htmlToText(parent.settings?.name || parent.name || '');
			const own = inSearch(term, parentName, parent.url) ? [{ id: `menu-${parent.id}`, label: parentName, icon: 'grid', href: parent.url }] : [];
			const children = (parent.submenu ?? [])
				.filter((child) => inSearch(term, child.settings?.name || child.name, child.url))
				.map((child) => ({ id: `menu-${child.id}`, label: htmlToText(child.settings?.name || child.name), description: parentName, icon: 'chevron-right', href: child.url }));

			return [...own, ...children];
		});
	});

	const actions = computed<CommandItem[]>(() => {
		const admin = session.urls.admin;
		const list: CommandItem[] = [
			{ id: 'new-post', label: __('New Post'), icon: 'plus', href: `${admin}post-new.php` },
			{ id: 'new-page', label: __('New Page'), icon: 'plus', href: `${admin}post-new.php?post_type=page` },
		];

		if (session.isPluginActive('woocommerce/woocommerce.php') && session.can('edit_products')) {
			list.push({ id: 'new-product', label: __('New Product'), icon: 'plus', href: `${admin}post-new.php?post_type=product` });
		}

		list.push({ id: 'view-site', label: __('View site'), icon: 'globe', href: session.urls.site });

		if (session.can('manage_options')) {
			list.push({ id: 'site-settings', label: __('Site settings'), icon: 'cog', href: `${admin}options-general.php` });
		}

		// With a scheme forced for everyone, offering to switch it would do nothing.
		if (!forced) {
			list.push(
				isDark.value
					? { id: 'light-mode', label: __('Light mode'), icon: 'sun', action: () => setColorScheme('light') }
					: { id: 'dark-mode', label: __('Dark mode'), icon: 'moon', action: () => setColorScheme('dark') },
			);
		}

		return list;
	});

	let timer: ReturnType<typeof setTimeout> | undefined;
	let latest = 0;

	watch(
		() => [parsed.value.cleanQuery, parsed.value.filter] as const,
		([term, filter]) => {
			clearTimeout(timer);

			if (!term || filter === 'quickActions' || filter === 'help') {
				remote.value = {};
				loading.value = false;

				return;
			}

			const searched = filter ? endpoints.value.filter((endpoint) => endpoint.slug === filter) : endpoints.value;

			timer = setTimeout(async () => {
				const current = ++latest;

				loading.value = true;

				const answers = await Promise.all(
					searched.map(async (endpoint) => {
						// Authors only see their own content in the admin; the search follows the same rule.
						const author = session.can('edit_others_posts') || ['user', 'category'].includes(endpoint.slug) ? '' : `&author=${session.user.id}`;

						try {
							const entries = await wp.request<RestEntry[]>('GET', `${endpoint.route}?search=${encodeURIComponent(term)}&per_page=${PER_TYPE}&context=view${author}`);

							return [endpoint.slug, entries ?? []] as const;
						} catch {
							return [endpoint.slug, [] as RestEntry[]] as const;
						}
					}),
				);

				if (current !== latest) {
					return;
				}

				remote.value = Object.fromEntries(
					answers.map(([slug, entries]) => [
						slug,
						entries.map((entry) => ({
							id: `${slug}-${entry.id}`,
							label: htmlToText(entry.title?.rendered || entry.name || entry.slug || `#${entry.id}`),
							description: entry.status,
							icon: slug === 'user' ? 'user' : 'file',
							href: entry.link || `${session.urls.admin}post.php?post=${entry.id}&action=edit`,
						})),
					]),
				);
				loading.value = false;
			}, DEBOUNCE);
		},
	);

	/** The groups the palette draws, in order: quick actions, menu, then one per content type. */
	const groups = computed<CommandGroup[]>(() => {
		const { filter, cleanQuery } = parsed.value;
		const result: CommandGroup[] = [];
		const shownActions = filter === 'quickActions' || filter === 'help' ? actions.value : filter ? [] : cleanQuery ? actions.value.filter((action) => inSearch(cleanQuery, action.label)) : actions.value;

		if (shownActions.length) {
			result.push({ label: __('Quick actions'), items: shownActions });
		}

		if (menuMatches.value.length) {
			result.push({ label: __('Menu'), items: menuMatches.value });
		}

		for (const endpoint of endpoints.value) {
			const items = remote.value[endpoint.slug] ?? [];

			if (items.length) {
				result.push({ label: endpoint.name, items });
			}
		}

		return result;
	});

	return { query, groups, loading };
}
