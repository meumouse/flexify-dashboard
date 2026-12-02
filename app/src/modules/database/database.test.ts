import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { button, mountForTest, printBootPage, settle, stubFetch, typeInto } from '@/modules/users/testing';
import DatabaseApp from './DatabaseApp.vue';
import { cellText, formatSize, isReadOnly, resultGrid } from './database';
import { routes } from './routes';

const TABLES = [{ name: 'wp_options', row_count: 480, size_mb: 3.2, is_wp_table: true }];

const respond = ({ url, method }: { url: string; method: string }) => {
	if (method !== 'GET') {
		return { data: [{ option_name: 'siteurl' }], rows_affected: 1, verified: true };
	}

	if (url.includes('/data')) {
		return { data: [{ option_id: 1, option_name: 'siteurl', autoload: null }], pagination: { page: 1, per_page: 25, total: 1, total_pages: 1 } };
	}

	return url.includes('database/tables') ? TABLES : [];
};

beforeEach(() => printBootPage());

afterEach(() => {
	vi.unstubAllGlobals();
	document.body.innerHTML = '';
});

describe('database helpers', () => {
	it('recognises the only kind of query the server will run', () => {
		expect(isReadOnly('SELECT * FROM wp_options')).toBe(true);
		expect(isReadOnly('  select 1')).toBe(true);
		expect(isReadOnly('DELETE FROM wp_options')).toBe(false);
		expect(isReadOnly('UPDATE wp_options SET x = 1')).toBe(false);
	});

	it('writes a table size the way a person reads one', () => {
		expect(formatSize(0.06)).toBe('0.06 MB');
		expect(formatSize(12.4)).toBe('12.4 MB');
		expect(formatSize(2048)).toBe('2.0 GB');
	});

	it('shows a cell of any kind as text', () => {
		expect(cellText(null)).toBe('');
		expect(cellText(42)).toBe('42');
		expect(cellText({ a: 1 })).toBe('{"a":1}');
	});

	it('gives every row of a result a position to be told apart by', () => {
		const grid = resultGrid([{ a: 1 }, { a: 1 }]);

		expect(grid.columns).toEqual(['a']);
		expect(new Set(grid.rows.map((row) => row.__fd_row)).size).toBe(2);
	});
});

describe('database explorer', () => {
	it('shows the rows of the table in the address, NULL included', async () => {
		stubFetch(respond);
		await mountForTest(DatabaseApp, routes, '/?table=wp_options');

		expect(document.body.textContent).toContain('siteurl');
		expect(document.body.textContent).toContain('NULL');
	});

	it('will not delete a table until the name is typed and the password given', async () => {
		const sent = stubFetch(respond);

		await mountForTest(DatabaseApp, routes, '/?table=wp_options');
		button('Delete table').click();
		await settle();

		const dialog = document.querySelector('dialog[open]')!;
		const confirm = button('Delete the table', dialog);

		expect(confirm.disabled).toBe(true);

		typeInto(dialog.querySelector<HTMLInputElement>('input[autocomplete="off"]')!, 'wp_options');
		await settle();

		expect(confirm.disabled).toBe(true);
		expect(sent.filter((request) => request.method !== 'GET')).toHaveLength(0);
	});

	it('runs only a SELECT', async () => {
		const sent = stubFetch(respond);

		await mountForTest(DatabaseApp, routes, '/?table=wp_options&tab=query');

		const box = document.querySelector('textarea')!;

		typeInto(box, 'DELETE FROM wp_options');
		await settle();

		expect(button('Run').disabled).toBe(true);
		expect(document.body.textContent).toContain('Only SELECT is allowed.');

		typeInto(box, 'SELECT option_name FROM wp_options');
		await settle();
		button('Run').click();
		await settle();

		expect(sent.find((request) => request.method === 'POST')?.body).toEqual({ query: 'SELECT option_name FROM wp_options' });
	});
});
