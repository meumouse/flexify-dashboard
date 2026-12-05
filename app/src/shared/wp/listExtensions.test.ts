import { describe, expect, it } from 'vitest';
import { NO_EXTENSIONS, buildListExtensionsUrl, readListExtensions } from './listExtensions';

describe('buildListExtensionsUrl', () => {
	it('asks the admin page for the rows on screen', () => {
		const url = new URL(buildListExtensionsUrl('https://shop.test/wp-admin/', 'abc', { list: 'orders' }, [12, 7]));

		expect(url.pathname).toBe('/wp-admin/admin.php');
		expect(url.searchParams.get('page')).toBe('flexify-dashboard-list-extensions');
		expect(url.searchParams.get('_wpnonce')).toBe('abc');
		expect(url.searchParams.get('list')).toBe('orders');
		expect(url.searchParams.get('ids')).toBe('12,7');
		expect(url.searchParams.has('type')).toBe(false);
	});

	it('names the taxonomy or the post type, and leaves the rows out when there are none', () => {
		const url = new URL(buildListExtensionsUrl('https://shop.test/wp-admin/', 'abc', { list: 'terms', type: 'product_cat' }));

		expect(url.searchParams.get('type')).toBe('product_cat');
		expect(url.searchParams.has('ids')).toBe(false);
	});
});

describe('readListExtensions', () => {
	it('keeps the columns, the cells and the bulk actions of a payload', () => {
		const payload = {
			columns: [{ key: 'erp', label: 'ERP' }],
			cells: { 12: { erp: '<span>Sent</span>' } },
			bulk_actions: [{ id: 'send_to_erp', label: 'Send to the ERP' }],
			row_actions: { 12: [{ id: 'invoice', label: 'Invoice', url: 'https://shop.test/wp-admin/admin-ajax.php?action=invoice' }] },
			states: { 12: ['Synced'] },
		};

		expect(readListExtensions(payload)).toEqual(payload);
	});

	it('answers no bulk actions, row actions or states for a payload without them', () => {
		expect(readListExtensions({ columns: [], cells: {} })).toEqual(NO_EXTENSIONS);
	});

	it('answers nothing added for anything that is not the payload', () => {
		expect(readListExtensions(null)).toEqual(NO_EXTENSIONS);
		expect(readListExtensions('<html>')).toEqual(NO_EXTENSIONS);
		expect(readListExtensions({ success: false })).toEqual(NO_EXTENSIONS);
	});
});
