import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { useApi } from '@/core/api';
import { ApiError } from '@/core/api/client';
import { bootJson } from '@/core/boot';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import { markShellDataStale } from '@/core/shellData';
import { useToasts } from '@/composables/useToasts';
import { settingsBody, wasKept, type Connector, type ConnectorsAnswer, type Credentials } from '@/shared/wp/connectors';

/**
 * The connectors: read through the panel's `connectors` route, written through the routes WordPress
 * already has — `wp/v2/settings` for the credentials (it checks an AI provider's key with the
 * provider and never answers a secret unmasked) and the plugin routes for the provider's plugin.
 */

/** Id of the JSON block `ConnectorsPage::get_boot_json()` prints next to the mount point. */
export const CONNECTORS_BOOT_ID = 'fd-connectors-page-data';

/** The AI plugin, in the directory and on the site. */
const AI_PLUGIN_SLUG = 'ai';

const KEY = ['connectors'];

/** The connectors. The first paint uses what the page printed, without a request. */
export function useConnectors() {
	const { panel } = useApi();
	const printed = bootJson<ConnectorsAnswer | null>(CONNECTORS_BOOT_ID, null);

	return useQuery({
		key: KEY,
		...(printed ? { initialData: () => printed } : {}),
		query: ({ signal }) => panel.request<ConnectorsAnswer>('GET', 'connectors', undefined, { signal }),
	});
}

/**
 * Every write of the screen. Each one reads the connectors again: installing a plugin, or storing
 * a key, changes what several of them say.
 */
export function useConnectorActions() {
	const { wp, panel } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	const refresh = () => refreshQueries(cache, KEY, ['plugins']);

	/** After a plugin was set up: it may have brought menu items and toolbar nodes of its own. */
	const refreshWithShell = () => {
		refresh();
		markShellDataStale();
	};

	/** Install a plugin of the directory when it is not on the site, then activate it. */
	async function setUp(slug: string, installed: boolean): Promise<void> {
		if (!installed) {
			await panel.request('POST', `plugin/install-repo/${encodeURIComponent(slug)}`);
		}

		await panel.request('POST', `plugin/activate/${encodeURIComponent(slug)}`);
	}

	return {
		/** A failure is not toasted: the form shows it under the field it is about. */
		connect: useMutation({
			mutation: async ({ connector, typed }: { connector: Connector; typed: Credentials }) => {
				const answer = await wp.request('POST', 'settings', settingsBody(connector, typed));

				if (!wasKept(connector, answer)) {
					throw new ApiError(sprintf(__('%s did not accept these credentials. Check them and try again.'), connector.name), 'connector_refused', 422);
				}
			},
			onSuccess: (_answer, { connector }) => {
				toasts.success(sprintf(__('%s connected'), connector.name));
				refresh();
			},
		}),
		disconnect: useMutation({
			mutation: (connector: Connector) => wp.request('POST', 'settings', settingsBody(connector, null)),
			onSuccess: (_answer, connector) => {
				toasts.success(sprintf(__('%s disconnected'), connector.name));
				refresh();
			},
			onError: (error) => toasts.error(errorMessage(error)),
		}),
		setUpPlugin: useMutation({
			mutation: (connector: Connector) => setUp(connector.plugin!.slug, connector.plugin!.installed),
			onSuccess: (_answer, connector) => toasts.success(sprintf(connector.plugin!.installed ? __('Plugin for %s activated') : __('Plugin for %s installed and activated'), connector.name)),
			onError: (error) => toasts.error(errorMessage(error)),
			// A plugin that installed and then failed to activate is still a change to show.
			onSettled: refreshWithShell,
		}),
		setUpAiPlugin: useMutation({
			mutation: (installed: boolean) => setUp(AI_PLUGIN_SLUG, installed),
			onSuccess: (_answer, installed) => toasts.success(installed ? __('AI plugin activated') : __('AI plugin installed and activated')),
			onError: (error) => toasts.error(errorMessage(error)),
			onSettled: refreshWithShell,
		}),
	};
}
