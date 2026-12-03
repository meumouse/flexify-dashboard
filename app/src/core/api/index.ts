import { createApiClient, type ApiClient, type ApiConfig } from './client';
import { useSessionStore } from '@/stores/session';

/**
 * The REST clients of the panel, bound to the signed-in user's nonce.
 *
 * Screens talk to these, never to `fetch` (AGENTS.md, section 4). Paths are relative to a namespace:
 *
 * ```ts
 * const { wp, panel } = useApi();
 * const posts = await wp.requestPage<Post>('posts?per_page=5');
 * await panel.request('POST', 'settings', changes);
 * ```
 *
 * One client per namespace, created on first use and shared afterwards.
 */

const clients = new Map<string, ApiClient>();
const configs: ApiConfig[] = [];
/** The newest nonce known, when it is newer than the one the page was printed with. */
let freshNonce: string | null = null;
let refreshing: Promise<string | null> | null = null;

/**
 * Use a newer REST nonce in every client, present and future.
 *
 * The page prints one when it loads; the shell gets another with every screen it shows without a
 * page load, and the clients ask for one themselves when the server says theirs expired.
 *
 * @param nonce The new nonce. An empty one is ignored.
 */
export function setRestNonce(nonce: string): void {
	if (!nonce) {
		return;
	}

	freshNonce = nonce;
	configs.forEach((config) => (config.nonce = nonce));
}

/**
 * Ask WordPress for a new REST nonce (its own `rest-nonce` action, the one the block editor uses).
 * Simultaneous requests that all failed on the old nonce share one answer.
 */
function refreshNonce(adminUrl: string): Promise<string | null> {
	refreshing ??= fetch(`${adminUrl}admin-ajax.php?action=rest-nonce`, { credentials: 'same-origin' })
		.then(async (response) => {
			const nonce = response.ok ? (await response.text()).trim() : '';

			// Signed out, the action answers "0": there is no nonce to continue with.
			if (!/^[a-f0-9]{10}$/.test(nonce)) {
				return null;
			}

			setRestNonce(nonce);

			return nonce;
		})
		.catch(() => null)
		.finally(() => (refreshing = null));

	return refreshing;
}

/** The plugin's own namespace. */
export const PANEL_NAMESPACE = 'flexify-dashboard/v1';

/**
 * A client for any namespace of the site's REST API (`wp/v2`, `wc/v3`, a sibling plugin's).
 *
 * @param namespace e.g. `wp/v2`.
 */
export function useNamespace(namespace: string): ApiClient {
	const session = useSessionStore();
	const root = session.rest.root.endsWith('/') ? session.rest.root : `${session.rest.root}/`;
	const key = `${root}${namespace}`;

	if (!clients.has(key)) {
		const config: ApiConfig = { restUrl: `${root}${namespace}/`, nonce: freshNonce ?? session.rest.nonce, refreshNonce: () => refreshNonce(session.urls.admin) };

		configs.push(config);
		clients.set(key, createApiClient(config));
	}

	return clients.get(key)!;
}

/** The two clients nearly every screen needs: WordPress core and the plugin's own routes. */
export function useApi(): { wp: ApiClient; panel: ApiClient } {
	return { wp: useNamespace('wp/v2'), panel: useNamespace(PANEL_NAMESPACE) };
}

/** Forget the clients, so a test can start from another session. */
export function resetApiClients(): void {
	clients.clear();
	configs.length = 0;
	freshNonce = null;
	refreshing = null;
}
