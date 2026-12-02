import { computed, onBeforeUnmount, onMounted, ref, watch, type ComputedRef, type Ref } from 'vue';
import { onBeforeRouteLeave, useRoute, useRouter, type LocationQuery } from 'vue-router';
import { useConfirm } from '@/composables/useConfirm';
import { __ } from '@/core/i18n';

/**
 * What the content screens (posts, media, comments) share: filters kept in the address bar, the way
 * back from a detail to its list, the sequential runner behind every bulk action, and the guard on
 * unsaved changes.
 *
 * It lives with the posts screen only because the three screens were ported together; nothing here
 * knows about posts.
 */

/** Filter values as the address bar can hold them. */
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
 * The query string for a set of filters. Empty values and values equal to the default are left out,
 * which keeps the address short and makes "no filters" look the same however the user got there.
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
 * The list filters, read from and written to the route query (`#/?status=hold&page=2`), so a list can
 * be reloaded and shared, and a detail opened from it comes back to it exactly. Writing replaces the
 * history entry: a filter change is not a place the back gesture should return to.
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

/**
 * Run one request per item, one after the other, and count the failures.
 *
 * The REST API has no batch route, so a bulk action is one request per item. They run in sequence:
 * a hundred parallel writes is what takes a shared host down, and the first thing it does is refuse
 * the rest of them.
 *
 * @param items What to act on.
 * @param action The request for one item.
 * @returns How many failed; the others went through.
 */
export async function runInSequence<T>(items: readonly T[], action: (item: T) => Promise<unknown>): Promise<number> {
	let failed = 0;

	for (const item of items) {
		try {
			await action(item);
		} catch {
			failed += 1;
		}
	}

	return failed;
}

/**
 * The rows picked for a bulk action, among the ones on screen.
 *
 * @param visible Ids of the rows shown now; "all" means all of these, never rows of another page.
 */
export function useSelection(visible: () => number[]) {
	const selected = ref<number[]>([]);

	const all = computed({
		get: () => visible().length > 0 && visible().every((id) => selected.value.includes(id)),
		set: (value: boolean) => (selected.value = value ? [...visible()] : []),
	});

	function toggle(id: number, value: boolean): void {
		const rest = selected.value.filter((entry) => entry !== id);

		selected.value = value ? [...rest, id] : rest;
	}

	function clear(): void {
		selected.value = [];
	}

	return { selected, all, toggle, clear, isSelected: (id: number) => selected.value.includes(id) };
}

/**
 * A search box that writes to a filter a moment after the typing stops, so each keystroke is not a
 * request.
 *
 * @param read The filter's current value.
 * @param write Applies the new value.
 * @param delay Milliseconds of quiet before writing.
 */
export function useSearchDraft(read: () => string, write: (value: string) => void, delay = 300): Ref<string> {
	const draft = ref(read());
	let timer: ReturnType<typeof setTimeout> | undefined;

	watch(draft, (value) => {
		clearTimeout(timer);
		timer = setTimeout(() => value !== read() && write(value), delay);
	});

	// The filter changed elsewhere (back gesture, a cleared filter): the box follows it.
	watch(read, (value) => {
		if (value !== draft.value) {
			draft.value = value;
		}
	});

	onBeforeUnmount(() => clearTimeout(timer));

	return draft;
}

/**
 * Keep an edit from being lost: closing the tab asks the browser's own question, and leaving the
 * route asks ours.
 *
 * @param dirty Whether there is something unsaved.
 */
export function useUnsavedChanges(dirty: Ref<boolean> | ComputedRef<boolean>): void {
	const confirm = useConfirm();

	const onBeforeUnload = (event: BeforeUnloadEvent) => {
		if (dirty.value) {
			event.preventDefault();
		}
	};

	onMounted(() => window.addEventListener('beforeunload', onBeforeUnload));
	onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload));

	onBeforeRouteLeave(async () => {
		if (!dirty.value) {
			return true;
		}

		return confirm({ title: __('Leave without saving?'), message: __('The changes made here will be lost.'), confirmLabel: __('Leave'), danger: true });
	});
}

/** A date and time the way the user's browser writes them. */
export function dateTimeText(value: string): string {
	const date = new Date(value);

	return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}
