import { describe, expect, it } from 'vitest';
import { buildOrderColumnsUrl, readOrderColumns } from './orderColumns';

describe('buildOrderColumnsUrl', () => {
	it('asks the admin page for the orders on screen', () => {
		const url = new URL(buildOrderColumnsUrl('https://shop.test/wp-admin/', 'abc', [12, 7]));

		expect(url.pathname).toBe('/wp-admin/admin.php');
		expect(url.searchParams.get('page')).toBe('flexify-dashboard-order-columns');
		expect(url.searchParams.get('_wpnonce')).toBe('abc');
		expect(url.searchParams.get('ids')).toBe('12,7');
	});
});

describe('readOrderColumns', () => {
	it('keeps the columns and the cells of a payload', () => {
		const payload = { columns: [{ key: 'erp', label: 'ERP' }], cells: { 12: { erp: '<span>Sent</span>' } } };

		expect(readOrderColumns(payload)).toEqual(payload);
	});

	it('answers no columns for anything that is not the payload', () => {
		expect(readOrderColumns(null)).toEqual({ columns: [], cells: {} });
		expect(readOrderColumns('<html>')).toEqual({ columns: [], cells: {} });
		expect(readOrderColumns({ success: false })).toEqual({ columns: [], cells: {} });
	});
});
