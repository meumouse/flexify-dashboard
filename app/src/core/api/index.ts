import { createApiClient, type ApiClient } from './client';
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
		clients.set(key, createApiClient({ restUrl: `${root}${namespace}/`, nonce: session.rest.nonce }));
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
}
