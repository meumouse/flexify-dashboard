import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { bootJson } from '@/core/boot';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import { keepAdminLinks, pluginPath, PLUGINS_SCRIPT_ID, type Plugin, type PluginInformation, type RepoPlugin } from './plugins';
import { refreshQueries } from '@/core/queries';

/**
 * Plugins: what is installed, what the directory offers, and what can be done to either — through
 * the routes the plugin adds, since WordPress has no REST for this.
 */

/** The plugins as the page printed them (`InstalledPlugins::print_script`), or none. */
export function printedPlugins(): Plugin[] {
	return Object.values(bootJson<Record<string, Plugin>>(PLUGINS_SCRIPT_ID, {}));
}

/**
 * The installed plugins. The first paint uses what the page printed, without a request; later reads
 * keep the row links only the admin page could see.
 */
export function usePlugins() {
	const { panel } = useApi();
	const printed = printedPlugins();

	return useQuery({
		key: ['plugins'],
		...(printed.length ? { initialData: () => printed } : {}),
		query: async ({ signal }) => {
			const result = await panel.request<{ plugins?: Record<string, Plugin> }>('GET', 'plugins', undefined, { signal });

			return keepAdminLinks(Object.values(result?.plugins ?? {}), printed);
		},
	});
}

/**
 * The directory card of a plugin, for "View details". It changes rarely: kept for an hour.
 *
 * @param slug Directory slug, or `null` while no card is open.
 */
export function usePluginInformation(slug: MaybeRefOrGetter<string | null>) {
	const { panel } = useApi();

	return useQuery({
		key: () => ['plugin-information', toValue(slug) ?? ''],
		enabled: () => Boolean(toValue(slug)),
		staleTime: 3_600_000,
		query: ({ signal }) => panel.request<PluginInformation>('GET', `plugin/information/${toValue(slug)}`, undefined, { signal }),
	});
}

/**
 * The WordPress.org directory, asked by the browser. It is public, on another origin, and gets no
 * nonce of ours — which is why this one request does not go through the site's REST client. Nothing
 * of the site is sent, only what was typed.
 *
 * @param search What was typed; two letters at least.
 */
export function useRepositorySearch(search: MaybeRefOrGetter<string>) {
	return useQuery({
		key: () => ['plugin-repo', toValue(search)],
		enabled: () => toValue(search).trim().length > 1,
		staleTime: 600_000,
		query: async ({ signal }) => {
			const url = new URL('https://api.wordpress.org/plugins/info/1.2/');

			url.searchParams.set('action', 'query_plugins');
			url.searchParams.set('request[search]', toValue(search).trim());
			url.searchParams.set('request[page]', '1');
			url.searchParams.set('request[per_page]', '12');
			url.searchParams.set('request[fields][short_description]', '1');
			url.searchParams.set('request[fields][icons]', '1');

			const response = await fetch(url, { signal });

			if (!response.ok) {
				throw new Error(__('The plugin directory could not be reached.'));
			}

			return (await response.json()) as { plugins: RepoPlugin[] };
		},
	});
}

/**
 * What can be done to a plugin. Each one reports what happened and makes the list read itself again,
 * because any of them changes what the list says.
 */
export function usePluginActions() {
	const { panel } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	const action = (method: 'POST' | 'DELETE', route: (file: string) => string, message: string) =>
		useMutation({
			mutation: (file: string) => panel.request(method, route(file)),
			onSuccess: () => {
				toasts.success(message);
				refreshQueries(cache, ['plugins']);
			},
			onError: (error) => toasts.error(errorMessage(error)),
		});

	return {
		activate: action('POST', (file) => `plugin/activate/${pluginPath(file)}`, __('Plugin activated')),
		deactivate: action('POST', (file) => `plugin/deactivate/${pluginPath(file)}`, __('Plugin deactivated')),
		update: action('POST', (file) => `plugin/update/${pluginPath(file)}`, __('Plugin updated')),
		remove: action('DELETE', (file) => `plugin/delete/${pluginPath(file)}`, __('Plugin deleted')),
		toggleAutoUpdate: action('POST', (file) => `plugin/toggle-auto-update/${pluginPath(file)}`, __('Automatic updates changed')),
		/** Takes the directory slug, not a file: the plugin is not on the site yet. */
		installFromRepo: action('POST', (slug) => `plugin/install-repo/${slug}`, __('Plugin installed')),
	};
}

/** Installing a plugin from a ZIP the user picked. */
export function useUploadPlugin() {
	const { panel } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	return useMutation({
		mutation: (file: File) => {
			const body = new FormData();

			body.append('plugin_zip', file, file.name);

			return panel.request('POST', 'plugin/install', body);
		},
		onSuccess: () => {
			toasts.success(__('Plugin installed'));
			refreshQueries(cache, ['plugins']);
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});
}
