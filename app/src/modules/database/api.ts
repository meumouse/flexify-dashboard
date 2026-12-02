import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { query } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import type { DatabaseTable, QueryResult, TableColumn, TableData } from './database';
import { refreshQueries } from '@/core/queries';

/**
 * The database, read-only except for dropping a table. The server only runs SELECT and caps the row
 * limit; this side does not try to enforce that again.
 */

/** The tables of the database. */
export function useTables() {
	const { panel } = useApi();

	return useQuery({
		key: ['db-tables'],
		query: async ({ signal }) => {
			const result = await panel.request<{ tables?: DatabaseTable[] } | DatabaseTable[]>('GET', 'database/tables', undefined, { signal });

			return Array.isArray(result) ? result : (result?.tables ?? []);
		},
	});
}

/**
 * The columns of a table.
 *
 * @param table The table, or `null` when its columns are not on screen.
 */
export function useTableStructure(table: MaybeRefOrGetter<string | null>) {
	const { panel } = useApi();

	return useQuery({
		key: () => ['db-structure', toValue(table) ?? ''],
		enabled: () => Boolean(toValue(table)),
		query: async ({ signal }) => {
			const result = await panel.request<{ columns?: TableColumn[] } | TableColumn[]>('GET', `database/tables/${toValue(table)}/structure`, undefined, { signal });

			return Array.isArray(result) ? result : (result?.columns ?? []);
		},
	});
}

/**
 * A page of a table's rows. The page on screen stays while the next one loads.
 *
 * @param table The table, or `null` when its rows are not on screen.
 * @param page Page number.
 * @param perPage Rows per page.
 */
export function useTableData(table: MaybeRefOrGetter<string | null>, page: MaybeRefOrGetter<number>, perPage: MaybeRefOrGetter<number>) {
	const { panel } = useApi();

	return useQuery({
		key: () => ['db-data', toValue(table) ?? '', toValue(page), toValue(perPage)],
		enabled: () => Boolean(toValue(table)),
		placeholderData: (previous: TableData | undefined) => previous,
		query: ({ signal }) => panel.request<TableData>('GET', `database/tables/${toValue(table)}/data${query({ page: toValue(page), per_page: toValue(perPage) })}`, undefined, { signal }),
	});
}

/** Run a read-only query. */
export function useRunQuery() {
	const { panel } = useApi();

	return useMutation({
		mutation: (sql: string) => panel.request<QueryResult>('POST', 'database/query', { query: sql }),
	});
}

/**
 * Drop a table, after asking for the password again.
 *
 * Nothing about it can be undone, and a signed-in tab left open is not proof that the person at the
 * keyboard meant to do this.
 */
export function useDropTable() {
	const { panel } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	return useMutation({
		mutation: async ({ table, password }: { table: string; password: string }) => {
			await panel.request('POST', 'database/verify-password', { password });

			return panel.request('DELETE', `database/tables/${table}`);
		},
		onSuccess: () => {
			toasts.success(__('Table deleted'));
			refreshQueries(cache, ['db-tables']);
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});
}
