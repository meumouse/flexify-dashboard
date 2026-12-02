import { describe, expect, it } from 'vitest';
import { customerFromAccount, customerLabel, customerLocation, customerPayload, customerReportParams, type CustomerFilters } from './customers';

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

describe('customerPayload', () => {
	const address = { first_name: '', last_name: '', company: '', address_1: '', address_2: '', city: '', state: '', postcode: '', country: '', phone: '' };
	const form = { email: ' ana@loja.test ', first_name: 'Ana', last_name: 'Lima', username: 'ana', billing: { ...address, email: '' }, shipping: { ...address } };

	it('gives the billing address the account e-mail when it has none', () => {
		expect(customerPayload(form, false).billing).toMatchObject({ email: 'ana@loja.test' });
		expect(customerPayload({ ...form, billing: { ...address, email: 'nf@loja.test' } }, false).billing).toMatchObject({ email: 'nf@loja.test' });
	});

	it('sends the username only when creating', () => {
		expect(customerPayload(form, true).username).toBe('ana');
		expect(customerPayload(form, false).username).toBeUndefined();
	});
});

describe('customerFromAccount', () => {
	it('lists an account without inventing what only Analytics knows', () => {
		const row = customerFromAccount({ id: 7, email: 'a@b.test', first_name: 'Ana', last_name: '', username: 'ana', date_created: '2026-01-01T00:00:00', billing: { city: 'Curitiba', country: 'BR' } });

		expect(row).toMatchObject({ id: 7, user_id: 7, name: 'Ana', city: 'Curitiba', country: 'BR' });
		expect(Number.isNaN(row.total_spend)).toBe(true);
	});
});
