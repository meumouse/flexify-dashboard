import { useQuery } from '@pinia/colada';
import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useNamespace } from '@/core/api';
import { query } from '@/core/api/client';

/**
 * What every dashboard card needs: the period it was given and a way to ask the REST API for it.
 *
 * Cards receive the period as `dateRange: [from, to]`, the props the 2.0.0 Vue cards received, so a
 * card written by another plugin for 2.0.0 keeps working.
 */

export type CardProps = {
	dateRange?: [Date, Date];
};

/** `2026-12-01`, in local time: the shape the REST routes and the date inputs take. */
export const isoDate = (date: Date): string =>
	`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Parse an `isoDate` back, or `null` for anything else. */
export const parseDay = (value: string | null | undefined): Date | null => {
	const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);

	return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
};

/** The period of a card, as dates and as day strings. */
export function useRange(dateRange: MaybeRefOrGetter<[Date, Date] | undefined>) {
	return computed(() => {
		const range = toValue(dateRange);
		const [from, to] = range?.length === 2 ? range : [new Date(), new Date()];

		return { from, to, fromIso: isoDate(from), toIso: isoDate(to) };
	});
}

/** `wp/v2/posts` → the `wp/v2` client and the `posts` route. Namespaces are two segments in WordPress. */
const split = (endpoint: string) => {
	const parts = endpoint.replace(/^\//, '').split('/');

	return { namespace: parts.slice(0, 2).join('/'), route: parts.slice(2).join('/') };
};

/**
 * A REST request for a card, cached under `['dashboard', ...key]`: cards on the same screen ask for
 * the same things, and the second one gets the answer the first already has.
 *
 * @param key What identifies the answer (the period included).
 * @param endpoint Full route, e.g. `wp/v2/posts` or `flexify-dashboard/v1/analytics/overview`.
 * @param params Query parameters; empty values are left out.
 */
export function useCardQuery<T>(key: MaybeRefOrGetter<unknown[]>, endpoint: string, params: MaybeRefOrGetter<Record<string, unknown>> = {}) {
	const { namespace, route } = split(endpoint);
	const client = useNamespace(namespace);

	return useQuery({
		key: () => ['dashboard', ...toValue(key)] as never,
		query: () => client.request<T>('GET', `${route}${query(toValue(params))}`),
	});
}

/** Format a count compactly: 1234 → 1.2k. */
export const compactNumber = (value: number): string => (value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(value));

/** A date as `1 Dec 2026`, in the page's language. */
export const shortDate = (value: string): string =>
	new Intl.DateTimeFormat(document.documentElement.lang || undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));

/** A sum of money in the store's currency. */
export const money = (value: number | undefined, currency: string): string =>
	new Intl.NumberFormat(document.documentElement.lang || undefined, { style: 'currency', currency }).format(Number(value ?? 0));
