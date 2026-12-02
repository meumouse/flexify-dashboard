import { describe, expect, it } from 'vitest';
import { csvToRows, emptyRow, parseCsv, rateChanges, ratesToCsv, rateToRow, type TaxRate } from './taxRates';

const stored: TaxRate = {
	id: 7,
	country: 'BR',
	state: 'PR',
	postcodes: ['80000*'],
	cities: ['CURITIBA', 'PINHAIS'],
	rate: '18.0000',
	name: 'ICMS',
	priority: 1,
	compound: false,
	shipping: true,
	order: 0,
	class: 'standard',
};

describe('tax rate rows', () => {
	it('show lists as WooCommerce writes them', () => {
		expect(rateToRow(stored)).toMatchObject({ postcodes: '80000*', cities: 'CURITIBA; PINHAIS', priority: '1' });
	});

	it('send only what changed: created, updated and deleted rows', () => {
		const before = [rateToRow(stored), { ...rateToRow(stored), id: 8, name: 'Other' }];
		const after = [{ ...before[0], rate: '12' }, { ...emptyRow(-1), country: 'br', rate: '5', cities: 'são paulo' }];
		const changes = rateChanges(before, after, 'standard');

		expect(changes.delete).toEqual([8]);
		expect(changes.update).toEqual([expect.objectContaining({ id: 7, rate: '12', order: 0 })]);
		expect(changes.create).toEqual([expect.objectContaining({ country: 'BR', rate: '5', cities: ['SÃO PAULO'], order: 1, class: 'standard' })]);
	});

	it('send nothing when nothing changed', () => {
		const rows = [rateToRow(stored)];

		expect(rateChanges(rows, structuredClone(rows), 'standard')).toEqual({ create: [], update: [], delete: [] });
	});
});

describe('tax rates CSV', () => {
	it('writes the columns WooCommerce reads, with * for any', () => {
		const csv = ratesToCsv([rateToRow(stored), { ...emptyRow(-1), rate: '5', name: 'Tax, federal' }], 'reduced-rate');

		expect(csv.split('\n')).toEqual([
			'Country code,State code,Postcode / ZIP,City,Rate %,Tax name,Priority,Compound,Shipping,Tax class',
			'BR,PR,80000*,CURITIBA;PINHAIS,18.0000,ICMS,1,0,1,reduced-rate',
			'*,*,*,*,5,"Tax, federal",1,0,1,reduced-rate',
		]);
	});

	it('reads a file back, quoted cells included', () => {
		const rows = csvToRows(ratesToCsv([rateToRow(stored), { ...emptyRow(-1), rate: '5', name: 'Tax, "federal"' }], 'standard'));

		expect(rows).toHaveLength(2);
		expect(rows[0]).toMatchObject({ id: -1, country: 'BR', cities: 'CURITIBA; PINHAIS', rate: '18.0000' });
		expect(rows[1]).toMatchObject({ id: -2, country: '', name: 'Tax, "federal"', shipping: true });
	});

	it('splits lines on any line ending and drops blank ones', () => {
		expect(parseCsv('a,b\r\n\r\nc,d\n')).toEqual([
			['a', 'b'],
			['c', 'd'],
		]);
	});
});
