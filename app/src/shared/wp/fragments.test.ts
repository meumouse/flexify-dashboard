import { describe, expect, it } from 'vitest';
import { buildFragmentsUrl, NO_FRAGMENTS, readFragments } from './fragments';

describe('buildFragmentsUrl', () => {
	it('names the region, and the object and the tab when there are any', () => {
		const url = new URL(buildFragmentsUrl('https://shop.test/wp-admin/', 'abc', { region: 'order', id: 12 }));

		expect(url.pathname).toBe('/wp-admin/admin.php');
		expect(url.searchParams.get('page')).toBe('flexify-dashboard-fragments');
		expect(url.searchParams.get('_wpnonce')).toBe('abc');
		expect(url.searchParams.get('region')).toBe('order');
		expect(url.searchParams.get('id')).toBe('12');
		expect(url.searchParams.has('tab')).toBe(false);

		expect(new URL(buildFragmentsUrl('https://shop.test/wp-admin/', 'abc', { region: 'woo-status', tab: 'erp' })).searchParams.get('tab')).toBe('erp');
	});
});

describe('readFragments', () => {
	it('keeps the slots something was printed in, and the tabs', () => {
		expect(readFragments({ slots: { after_billing_address: '<p>CPF</p>', empty: '', odd: 3 }, tabs: [{ id: 'erp', label: 'ERP' }, null, { id: 1 }] })).toEqual({
			slots: { after_billing_address: '<p>CPF</p>' },
			tabs: [{ id: 'erp', label: 'ERP' }],
		});
	});

	it('answers nothing for what is not the payload', () => {
		expect(readFragments('<!DOCTYPE html>')).toBe(NO_FRAGMENTS);
		expect(readFragments(null)).toBe(NO_FRAGMENTS);
		expect(readFragments({ slots: [] })).toBe(NO_FRAGMENTS);
	});
});
