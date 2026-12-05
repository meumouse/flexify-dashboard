import { useMutation, useQuery, type EntryKey } from '@pinia/colada';
import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { errorMessage } from '@/core/errors';
import { _n, sprintf } from '@/core/i18n';
import { buildListExtensionsUrl, readListExtensions, type ExtendedList, type ExtensionBulkAction, type ListExtensions } from '@/shared/wp/listExtensions';
import { useSessionStore } from '@/stores/session';
import type { DropdownItem } from '@/ui/Dropdown.vue';
import { useToasts } from './useToasts';

/** Prefix of the table column key of a plugin's column, so it never meets one of the list's own. */
export const EXTENSION_COLUMN = 'plugin-';

/** A plugin's column, with the key it has in the list's table. */
export interface ExtensionTableColumn {
	/** The plugin's own key: names the cell. */
	key: string;
	label: string;
	/** Key of the column in the table, and of its `cell-…` slot. */
	slot: string;
}

export interface ListExtensionsOptions {
	/**
	 * Key the query sits under. With the list's own root key, whatever refreshes the list refreshes
	 * what plugins show for its rows too.
	 */
	rootKey?: EntryKey;
	/** Whether the list has columns to add to. Without them no column is drawn, whatever plugins registered. */
	columns?: boolean;
	/** Called after a bulk action ran, to read the list again. */
	onDone?: () => void;
}

/**
 * What other plugins add to a list of wp-admin, for the panel's list of the same things: their
 * columns with the cells of the rows on screen, and their bulk actions (`Rest\ListExtensions`).
 *
 * A plugin does nothing new to show up: it uses the hooks of the native list. A list that fails to
 * read its extensions is a list without them, never a list that fails.
 *
 * @param target The list.
 * @param ids The rows on screen; with none, nothing is asked.
 * @param options Where the query sits, whether there are columns, and what to do after an action.
 */
export function useListExtensions(target: MaybeRefOrGetter<ExtendedList>, ids: MaybeRefOrGetter<number[]>, options: ListExtensionsOptions = {}) {
	const { wp } = useApi();
	const session = useSessionStore();
	const toasts = useToasts();
	const withColumns = options.columns ?? true;
	const sentIds = () => toValue(ids);
	const address = (rows: number[] = []) => buildListExtensionsUrl(session.urls.admin, session.rest.nonce, toValue(target), rows);

	const query = useQuery<ListExtensions>({
		key: () => [...(options.rootKey ?? ['list-extensions']), 'extensions', toValue(target).list, toValue(target).type ?? '', sentIds().join(',')],
		enabled: () => toValue(ids).length > 0,
		query: async () => readListExtensions(await wp.requestUrl<unknown>('GET', address(sentIds()))),
		placeholderData: (previous) => previous,
	});

	const mutation = useMutation<{ done: number }, { action: ExtensionBulkAction; rows: number[] }>({
		mutation: ({ action, rows }) => wp.requestUrl<{ done: number }>('POST', address(), { action: action.id, ids: rows }),
		onSuccess: ({ done }, { action }) => {
			toasts.success(sprintf(_n('Applied to %d item', 'Applied to %d items', done), done), { title: action.label });
			void query.refetch();
			options.onDone?.();
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});

	const columns: ComputedRef<ExtensionTableColumn[]> = computed(() => (withColumns ? (query.data.value?.columns ?? []) : []).map((column) => ({ ...column, slot: `${EXTENSION_COLUMN}${column.key}` })));
	const bulkActions = computed(() => query.data.value?.bulk_actions ?? []);

	return {
		/** The plugins' columns, in the order they placed them. */
		columns,
		/**
		 * What a plugin printed in a column for a row: HTML the server already cut down. `undefined`
		 * while the cells of a page that just arrived are still on their way.
		 */
		cell: (id: number, key: string): string | undefined => query.data.value?.cells[id]?.[key],
		/**
		 * The links plugins add to the actions of a row, as items of its menu: each one is an address
		 * the plugin answers, so the menu follows it and the list has nothing to run.
		 *
		 * @param id The row.
		 * @param separator Whether a separator comes first, for a menu that has items of its own before.
		 */
		rowActions(id: number, separator = true): DropdownItem[] {
			const actions = query.data.value?.row_actions[id] ?? [];

			return [
				...(separator && actions.length ? [{ id: 'extension-separator', label: '', separator: true }] : []),
				...actions.map((action) => ({ id: `extension:${action.id}`, label: action.label, icon: 'bolt', href: action.url })),
			];
		},
		/** The labels plugins put next to the title of a row. */
		states: (id: number): string[] => query.data.value?.states[id] ?? [],
		/** Whether cells are being fetched. */
		isLoading: query.isLoading,
		/** Read the extensions of the rows on screen again. */
		refetch: (): void => void query.refetch(),
		/** The plugins' bulk actions. */
		bulkActions,
		/**
		 * Run one of the plugins' bulk actions on the given rows. Says how it went in a toast.
		 *
		 * @param id Id of the action, as in `bulkActions`.
		 * @param rows The rows picked.
		 */
		run(id: string, rows: number[]): void {
			const action = bulkActions.value.find((item) => item.id === id);

			if (action && rows.length) {
				mutation.mutate({ action, rows });
			}
		},
		/** Whether a bulk action is running. */
		isRunning: mutation.isLoading,
	};
}
