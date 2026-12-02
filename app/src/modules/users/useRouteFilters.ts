import { computed, onBeforeUnmount, toValue, watch, type ComputedRef, type MaybeRefOrGetter } from 'vue';
import { useRoute, useRouter, type LocationQuery, type LocationQueryRaw } from 'vue-router';

/**
 * Filters of a list kept in the address (`#/?role=editor&page=2`), so a list can be reloaded,
 * bookmarked and shared, and the back gesture from a detail returns to the same page of it.
 *
 * Shared by the admin screens of phase 7 (users, plugins, database, activity log, notices).
 */

/** A set of filters and their defaults: numbers stay numbers when read back. */
export type FilterValues = Record<string, string | number>;

/**
 * The filters a query string holds, each one falling back to its default when missing or, for a
 * number, unreadable.
 *
 * @param defaults Every filter with its default value.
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
 * The query string of a set of filters. Values equal to their default are left out, so "no
 * filters" is one address however the user got there.
 *
 * @param defaults Every filter with its default value.
 * @param values The filters to write.
 */
export function writeFilters<T extends FilterValues>(defaults: T, values: T): Record<string, string> {
	const query: Record<string, string> = {};

	(Object.keys(values) as (keyof T & string)[]).forEach((key) => {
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
 * @param defaults Every filter with its default value.
 */
export function useRouteFilters<T extends FilterValues>(defaults: T): { filters: ComputedRef<T>; setFilters: (patch: Partial<T>) => void } {
	const route = useRoute();
	const router = useRouter();
	const filters = computed(() => readFilters(defaults, route.query));

	function setFilters(patch: Partial<T>): void {
		const query: LocationQueryRaw = writeFilters(defaults, { ...filters.value, ...patch });

		router.replace({ path: route.path, query });
	}

	return { filters, setFilters };
}

/**
 * Ask before the browser leaves the page while a form has unsaved changes: closing the tab,
 * reloading, following a link out of the screen.
 *
 * @param dirty Whether there is something to lose.
 */
export function useUnsavedChanges(dirty: MaybeRefOrGetter<boolean>): void {
	const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();

	watch(
		() => toValue(dirty),
		(value) => (value ? window.addEventListener('beforeunload', onBeforeUnload) : window.removeEventListener('beforeunload', onBeforeUnload)),
		{ immediate: true },
	);

	onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload));
}

/**
 * Wait a moment after the last keystroke before searching: one request per pause, not per letter.
 *
 * @param apply What to do with the text once the user stops typing.
 * @param delay Milliseconds.
 */
export function debounce<A extends unknown[]>(apply: (...args: A) => void, delay = 300): (...args: A) => void {
	let timer: ReturnType<typeof setTimeout> | undefined;

	return (...args: A) => {
		clearTimeout(timer);
		timer = setTimeout(() => apply(...args), delay);
	};
}
