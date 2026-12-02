/**
 * The database explorer's types and arithmetic.
 */

/** A table of the site's database. */
export interface DatabaseTable {
	name: string;
	is_wp_table: boolean;
	row_count: number;
	size_mb: number;
}

/** A column of a table, as `SHOW COLUMNS` describes it. */
export interface TableColumn {
	Field: string;
	Type: string;
	Null: string;
	Key: string;
	Default: string | null;
	Extra: string;
}

/** A page of a table's rows. */
export interface TableData {
	data: Record<string, unknown>[];
	pagination: { page: number; per_page: number; total: number; total_pages: number };
}

/** What a query answered. */
export interface QueryResult {
	data: Record<string, unknown>[];
	rows_affected: number;
}

/**
 * The only kind of query the server runs: a SELECT. Said here before a query is sent, so the user
 * is told why the button does nothing instead of getting a refusal back.
 *
 * @param sql The query.
 */
export function isReadOnly(sql: string): boolean {
	return /^\s*select\b/i.test(sql);
}

/**
 * A table size the way a person reads one.
 *
 * @param mb Megabytes.
 */
export function formatSize(mb: number): string {
	return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb.toFixed(mb < 1 ? 2 : 1)} MB`;
}

/**
 * A cell out of the database holds anything; this is it as text.
 *
 * @param value The cell.
 */
export function cellText(value: unknown): string {
	if (value === null || value === undefined) {
		return '';
	}

	return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

/** Key the rows of a result are told apart by: a result has no id column of its own to trust. */
export const ROW_KEY = '__fd_row';

/**
 * The rows of a result with a position each, and the columns they have.
 *
 * @param rows What the server answered.
 */
export function resultGrid(rows: Record<string, unknown>[]): { columns: string[]; rows: Record<string, unknown>[] } {
	return {
		columns: Object.keys(rows[0] ?? {}),
		rows: rows.map((row, index) => ({ ...row, [ROW_KEY]: index })),
	};
}
