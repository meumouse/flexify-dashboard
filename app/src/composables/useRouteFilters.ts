import { computed, type ComputedRef } from 'vue';
import { useRoute, useRouter, type LocationQuery } from 'vue-router';

/**
 * Filters of a list kept in the address (`#/?status=draft&page=2`), so a list can be reloaded,
 * bookmarked and shared, and the back gesture from a detail returns to the same page of it.
 *
 * Values equal to their default are left out of the address, which keeps it short and makes "no
 * filters" one address however the user got there.
 */

/** Filter values as the address can hold them: numbers stay numbers when read back. */
export type FilterValues = Record<string, string | number>;

/**
 * The filters a query string describes: every key of `defaults`, from the query when present and
 * of the same kind as the default (a number default takes a number, or falls back).
 *
 * @param defaults Every filter and its value when absent.
 * @param query The route query.
 */
export function readFilters<T extends FilterValues>(defaults: T, query: LocationQuery): T {
	const result = { ...defaults };

	(Object.keys(defaults) as (keyof T & string)[]).forEach((key) => {
		const raw = query[key];
		const value = Array.isArray(raw) ? raw[0] : raw;

		if (value === null || value === undefined) {
			return;
		}

		result[key] = (typeof defaults[key] === 'number' ? Number(value) || defaults[key] : value) as T[keyof T & string];
	});

	return result;
}

/**
 * The query string for a set of filters: empty values and values equal to the default are left out.
 *
 * @param defaults Every filter and its value when absent.
 * @param values The filters to write.
 */
export function filtersToQuery<T extends FilterValues>(defaults: T, values: Partial<T>): Record<string, string> {
	const query: Record<string, string> = {};

	(Object.keys(defaults) as (keyof T & string)[]).forEach((key) => {
		const value = values[key];

		if (value === '' || value === null || value === undefined || String(value) === String(defaults[key])) {
			return;
		}

		query[key] = String(value);
	});

	return query;
}

/**
 * The filters of the current route, and a way to change some of them.
 *
 * A change replaces the history entry instead of adding one: typing in a search box must not leave
 * a trail of entries for the back gesture to walk through.
 *
 * @param defaults Every filter and its value when absent (a getter when the defaults depend on the screen).
 */
export function useRouteFilters<T extends FilterValues>(defaults: T | (() => T)): { filters: ComputedRef<T>; setFilters: (patch: Partial<T>) => void } {
	const route = useRoute();
	const router = useRouter();
	const base = () => (typeof defaults === 'function' ? defaults() : defaults);
	const filters = computed(() => readFilters(base(), route.query));

	function setFilters(patch: Partial<T>): void {
		void router.replace({ path: route.path, query: filtersToQuery(base(), { ...filters.value, ...patch }) });
	}

	return { filters, setFilters };
}

/**
 * Go back to where the user came from inside the screen (the list, with its filters), or to
 * `fallback` when the page was opened directly on a detail: a back that left the screen would
 * surprise more than help.
 */
export function useGoBack(): (fallback?: string) => void {
	const router = useRouter();

	return (fallback = '/') => {
		if (typeof window !== 'undefined' && (window.history.state as { back?: string | null } | null)?.back) {
			router.back();
		} else {
			void router.push(fallback);
		}
	};
}
