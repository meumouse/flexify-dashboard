import { computed, onBeforeUnmount, onMounted, ref, type Ref } from 'vue';
import { applyStoredColumns, type StoredColumn } from './postsData';
import type { PostColumn } from './types';

/**
 * What the posts screen remembers between visits, in this browser. The keys are the ones the 2.0.0
 * screens used, so a preference set before the update survives it.
 */

function read<T>(key: string, fallback: T): T {
	try {
		const value = window.localStorage.getItem(key);

		return value ? (JSON.parse(value) as T) : fallback;
	} catch {
		return fallback;
	}
}

function write(key: string, value: unknown): void {
	try {
		window.localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
	} catch {
		// Private windows refuse to store anything; the preference lasts for this visit only.
	}
}

const storageKey = (postType: string, suffix: string) => `flexify_dashboard_${postType}_${suffix}`;

/**
 * Which columns show, and in what order, over whatever the server sent.
 *
 * @param postType Each post type remembers its own.
 * @param fromServer The columns of the last answer.
 */
export function usePostColumns(postType: string, fromServer: () => PostColumn[]) {
	const stored = ref<StoredColumn[]>(read(storageKey(postType, 'columns'), []));
	const expandAll = ref<boolean>(read(storageKey(postType, 'expand_all'), false));

	const columns = computed(() => applyStoredColumns(fromServer(), stored.value));

	function persist(next: PostColumn[]): void {
		stored.value = next.map((column) => ({ key: column.key, active: column.active }));
		write(storageKey(postType, 'columns'), stored.value);
	}

	function toggleColumn(key: string): void {
		persist(columns.value.map((column) => (column.key === key ? { ...column, active: !column.active } : column)));
	}

	function moveColumn(key: string, direction: -1 | 1): void {
		const next = [...columns.value];
		const index = next.findIndex((column) => column.key === key);
		const target = index + direction;

		if (index < 0 || target < 0 || target >= next.length) {
			return;
		}

		[next[index], next[target]] = [next[target], next[index]];
		persist(next);
	}

	function setExpandAll(value: boolean): void {
		expandAll.value = value;
		write(storageKey(postType, 'expand_all'), value);
	}

	return { columns, toggleColumn, moveColumn, expandAll, setExpandAll };
}

export type ViewMode = 'table' | 'sidebar' | 'calendar';

const VIEW_KEY = 'flexify-dashboard-posts-view-mode';

/** The reading layout needs room for a list and a page side by side. */
const SIDEBAR_MIN_WIDTH = 1024;

/**
 * Table, sidebar or calendar, remembered between visits. A window too narrow for the sidebar shows
 * the table instead, without forgetting the choice.
 */
export function useViewMode(): { mode: Ref<ViewMode>; setMode: (mode: ViewMode) => void; wide: Ref<boolean> } {
	const stored = (() => {
		try {
			const value = window.localStorage.getItem(VIEW_KEY);

			return value === 'sidebar' || value === 'calendar' ? value : 'table';
		} catch {
			return 'table';
		}
	})() as ViewMode;

	const chosen = ref<ViewMode>(stored);
	const wide = ref(window.innerWidth >= SIDEBAR_MIN_WIDTH);
	const onResize = () => (wide.value = window.innerWidth >= SIDEBAR_MIN_WIDTH);

	onMounted(() => window.addEventListener('resize', onResize));
	onBeforeUnmount(() => window.removeEventListener('resize', onResize));

	const mode = computed({
		get: () => (chosen.value === 'sidebar' && !wide.value ? 'table' : chosen.value),
		set: (value: ViewMode) => setMode(value),
	});

	function setMode(value: ViewMode): void {
		chosen.value = value;
		write(VIEW_KEY, value);
	}

	return { mode, setMode, wide };
}
