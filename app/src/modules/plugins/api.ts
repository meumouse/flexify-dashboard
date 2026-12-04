import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { bootJson } from '@/core/boot';
import { ApiError } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import { keepAdminLinks, pluginPath, PLUGINS_SCRIPT_ID, repositoryUrl, type ExtensionCatalog, type Plugin, type PluginInformation, type RepoPage, type UploadedPlugin } from './plugins';
import { refreshQueries } from '@/core/queries';
import { markShellDataStale } from '@/core/shellData';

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
 * With nothing typed it lists the featured plugins, as the core "Add Plugins" screen opens; a search
 * starts at two letters.
 *
 * @param search What was typed.
 * @param page Which page of the results, from 1.
 */
export function useRepositorySearch(search: MaybeRefOrGetter<string>, page: MaybeRefOrGetter<number> = 1) {
	// One letter is not a search yet: the featured plugins stay.
	const term = () => (toValue(search).trim().length > 1 ? toValue(search).trim() : '');

	return useQuery({
		key: () => ['plugin-repo', term() || 'featured', toValue(page)],
		staleTime: 600_000,
		query: async ({ signal }) => {
			const response = await fetch(repositoryUrl(term(), toValue(page)), { signal });

			if (!response.ok) {
				throw new ApiError(__('The WordPress.org plugin directory could not be reached. Try again in a moment.'), 'repository_unreachable', response.status);
			}

			return (await response.json()) as RepoPage;
		},
	});
}

/**
 * The MeuMouse.com extensions, from the MDS catalog the site keeps for six hours. Asked only when
 * the tab that shows them opens.
 *
 * @param enabled Whether the tab is open.
 */
export function useExtensions(enabled: MaybeRefOrGetter<boolean>) {
	const { panel } = useApi();

	return useQuery({
		key: ['extensions'],
		enabled: () => toValue(enabled),
		staleTime: 600_000,
		query: ({ signal }) => panel.request<ExtensionCatalog>('GET', 'extensions', undefined, { signal }),
	});
}

/** Installing a free MeuMouse.com extension from the package its catalog entry lists. */
export function useInstallExtension() {
	const { panel } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	return useMutation({
		mutation: (slug: string) => panel.request('POST', `extensions/install/${encodeURIComponent(slug)}`),
		onSuccess: () => {
			toasts.success(__('Extension installed'));
			refreshQueries(cache, ['plugins'], ['extensions']);
		},
		onError: (error) => toasts.error(errorMessage(error)),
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

	// A plugin switched on or off takes its menu items and toolbar nodes with it: `changesShell` has
	// the shell read both again, since the page they were printed on stays.
	const action = (method: 'POST' | 'DELETE', route: (file: string) => string, message: string, changesShell = false) =>
		useMutation({
			mutation: (file: string) => panel.request(method, route(file)),
			onSuccess: () => {
				toasts.success(message);
				refreshQueries(cache, ['plugins'], ['extensions']);

				if (changesShell) {
					markShellDataStale();
				}
			},
			onError: (error) => toasts.error(errorMessage(error)),
		});

	return {
		activate: action('POST', (file) => `plugin/activate/${pluginPath(file)}`, __('Plugin activated'), true),
		deactivate: action('POST', (file) => `plugin/deactivate/${pluginPath(file)}`, __('Plugin deactivated'), true),
		update: action('POST', (file) => `plugin/update/${pluginPath(file)}`, __('Plugin updated')),
		remove: action('DELETE', (file) => `plugin/delete/${pluginPath(file)}`, __('Plugin deleted')),
		toggleAutoUpdate: action('POST', (file) => `plugin/toggle-auto-update/${pluginPath(file)}`, __('Automatic updates changed')),
		/** Takes the directory slug, not a file: the plugin is not on the site yet. */
		installFromRepo: action('POST', (slug) => `plugin/install-repo/${slug}`, __('Plugin installed')),
	};
}

/**
 * Installing a plugin from a ZIP the user picked. A failure is not toasted: the upload dialog shows it
 * on the file's row, next to the button that tries again.
 */
export function useUploadPlugin() {
	const { panel } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	return useMutation({
		mutation: ({ file, onProgress }: { file: File; onProgress?: (sent: number) => void }) => {
			const body = new FormData();

			body.append('plugin_zip', file, file.name);

			return panel.upload<UploadedPlugin>('plugin/install', body, onProgress);
		},
		onSuccess: (result) => {
			toasts.success(result.message || __('Plugin installed'));
			refreshQueries(cache, ['plugins'], ['extensions']);
		},
	});
}
