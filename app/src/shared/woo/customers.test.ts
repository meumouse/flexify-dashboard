import { describe, expect, it } from 'vitest';
import { customerLabel, customerLocation, customerReportParams, type CustomerFilters } from './customers';

const base: CustomerFilters = { search: '', type: 'all', orderby: 'date_last_active', order: 'desc', page: 1, per_page: 20 };

describe('customerReportParams', () => {
	it('asks for the page with the default ordering and no filters', () => {
		expect(customerReportParams(base)).toEqual({ page: 1, per_page: 20, orderby: 'date_last_active', order: 'desc' });
	});

	it('searches every field at once', () => {
		expect(customerReportParams({ ...base, search: '  ana ' })).toMatchObject({ search: 'ana', searchby: 'all' });
	});

	it('narrows to registered customers or guests', () => {
		expect(customerReportParams({ ...base, type: 'guest' }).user_type).toBe('guest');
		expect(customerReportParams(base).user_type).toBeUndefined();
	});

	it('falls back to the default ordering for one the report does not know', () => {
		expect(customerReportParams({ ...base, orderby: 'drop table', order: 'asc' })).toMatchObject({ orderby: 'date_last_active', order: 'asc' });
	});
});

describe('customer labels', () => {
	it('joins what is known of the place', () => {
		expect(customerLocation({ city: 'Curitiba', state: 'PR', country: 'BR' })).toBe('Curitiba, PR, BR');
		expect(customerLocation({ city: '', state: '', country: 'BR' })).toBe('BR');
	});

	it('uses the e-mail when there is no name', () => {
		expect(customerLabel({ name: ' ', email: 'a@b.test', username: 'a' })).toBe('a@b.test');
	});
});
