import { computed, type ComputedRef } from 'vue';
import { useRoute, useRouter, type LocationQuery } from 'vue-router';

/**
 * Filters kept in the address bar (`#/?status=draft&page=2`), so a list can be reloaded, bookmarked
 * and shared — and so leaving it for a detail and coming back restores it exactly.
 *
 * Values equal to the default are left out of the address, which keeps it short and makes "no
 * filters" look the same however the user got there.
 */

export type FilterValues = Record<string, string | number>;

/**
 * The filters a query string describes: every key of `defaults`, from the query when present and of
 * the same kind as the default (a number default takes a number, or falls back).
 *
 * @param defaults Every filter and its value when absent.
 * @param query The route query.
 */
export function readFilters<T extends FilterValues>(defaults: T, query: LocationQuery): T {
	const result = { ...defaults };

	(Object.keys(defaults) as (keyof T)[]).forEach((key) => {
		const raw = query[String(key)];
		const value = Array.isArray(raw) ? raw[0] : raw;

		if (value === null || value === undefined) {
			return;
		}

		result[key] = (typeof defaults[key] === 'number' ? Number(value) || defaults[key] : value) as T[keyof T];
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

	(Object.keys(defaults) as (keyof T)[]).forEach((key) => {
		const value = values[key];

		if (value === '' || value === null || value === undefined || String(value) === String(defaults[key])) {
			return;
		}

		query[String(key)] = String(value);
	});

	return query;
}

/**
 * The list filters, read from and written to the route query. Writing replaces the history entry:
 * a filter change is not a place the back gesture should return to.
 *
 * @param defaults Every filter and its value when absent.
 */
export function useRouteFilters<T extends FilterValues>(defaults: T): { filters: ComputedRef<T>; setFilters: (patch: Partial<T>) => void } {
	const route = useRoute();
	const router = useRouter();
	const filters = computed(() => readFilters(defaults, route.query));

	function setFilters(patch: Partial<T>): void {
		void router.replace({ path: route.path, query: filtersToQuery(defaults, { ...filters.value, ...patch }) });
	}

	return { filters, setFilters };
}

/**
 * Go back to where the user came from inside the screen (the list, with its filters), or to
 * `fallback` when the page was opened directly on a detail — a back that left the screen would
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
