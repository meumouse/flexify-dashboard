import { PANEL_NAMESPACE, useNamespace } from '@/core/api';
import { query, type ApiClient, type Method, type Page } from '@/core/api/client';

/**
 * The REST clients of the WooCommerce screens: WooCommerce's own routes (`wc/v3`, `wc-analytics`,
 * `wc-admin`) and the
 * plugin's WooCommerce routes (`flexify-dashboard/v1/woocommerce/…`: summaries, bulk actions, the
 * order context), which answer what `wc/v3` cannot.
 */
export interface WooApi {
	/** `wc/v3`, e.g. `wc.request('GET', 'orders/12')`. */
	wc: ApiClient;
	/** `wc-analytics`, the reports WooCommerce's own screens read: `analytics.requestPage('reports/customers')`. */
	analytics: ApiClient;
	/** `wc-admin`, the internal routes of WooCommerce's admin (payments order, options). */
	admin: ApiClient;
	/** A plugin WooCommerce route, e.g. `fd('POST', 'products/bulk', payload)`. */
	fd: <T>(method: Method, path: string, body?: unknown, options?: { signal?: AbortSignal }) => Promise<T>;
}

/** The clients, bound to the signed-in user's nonce. */
export function useWooApi(): WooApi {
	const wc = useNamespace('wc/v3');
	const panel = useNamespace(PANEL_NAMESPACE);

	return {
		wc,
		analytics: useNamespace('wc-analytics'),
		admin: useNamespace('wc-admin'),
		fd: (method, path, body, options) => panel.request(method, `woocommerce/${path.replace(/^\//, '')}`, body, options),
	};
}

/** Query parameters with the empty ones dropped, so two equal filters make one cache key. */
export function cleanParams(params: Record<string, unknown>): Record<string, string | number | boolean> {
	const clean: Record<string, string | number | boolean> = {};

	for (const [key, value] of Object.entries(params)) {
		if (value !== undefined && value !== null && value !== '') {
			clean[key] = value as string | number | boolean;
		}
	}

	return clean;
}

/** A path with its query string: `('orders', { page: 2 })` → `orders?page=2`. */
export function withQuery(path: string, params: Record<string, unknown> = {}): string {
	return `${path}${query(params)}`;
}

/**
 * Every item of a list route, a hundred per page, up to `maxPages` pages.
 *
 * Used where the screen needs the whole set at once (the category tree, an attribute's values, a
 * product's variations) and the store is not expected to have thousands of them.
 */
export async function fetchAll<T>(client: ApiClient, path: string, params: Record<string, unknown> = {}, maxPages = 10): Promise<T[]> {
	const all: T[] = [];

	for (let page = 1; page <= maxPages; page += 1) {
		const items = await client.request<T[]>('GET', withQuery(path, { ...params, per_page: 100, page }));
		const list = Array.isArray(items) ? items : [];

		all.push(...list);

		if (list.length < 100) {
			break;
		}
	}

	return all;
}

export type { Page };
