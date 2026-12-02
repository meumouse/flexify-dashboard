import { describe, expect, it } from 'vitest';
import { apiSettingsSchema, apiValuesToSave, initialValues } from './settings';
import { locationsToPicker, pickerToLocations, regionOptions, regionSummary, type Continent, type Country } from './shipping';

// The continent's copy of the country carries the currency's name, as `data/continents` returns it.
const continents: Continent[] = [{ code: 'SA', name: 'South America', countries: [{ code: 'BR', name: 'Brazilian real' } as { code: string }] }];
const countries: Country[] = [{ code: 'BR', name: 'Brazil', states: [{ code: 'PR', name: 'Paraná' }] }];

describe('shipping regions', () => {
	it('lists continents, countries and states with the type in the value, named as countries', () => {
		expect(regionOptions(continents, countries)).toEqual([
			{ value: 'continent:SA', label: 'South America' },
			{ value: 'country:BR', label: 'Brazil' },
			{ value: 'state:BR:PR', label: 'Brazil — Paraná' },
		]);
	});

	it('goes to the picker and back without losing anything', () => {
		const locations = [
			{ type: 'state' as const, code: 'BR:PR' },
			{ type: 'postcode' as const, code: '80000-*' },
			{ type: 'postcode' as const, code: '81000...82000' },
		];
		const picker = locationsToPicker(locations);

		expect(picker).toEqual({ regions: ['state:BR:PR'], postcodes: '80000-*\n81000...82000' });
		expect(pickerToLocations(picker.regions, `${picker.postcodes}\n\n`)).toEqual(locations);
	});

	it('names the first regions and counts the rest', () => {
		const labels = new Map(regionOptions(continents, countries).map((option) => [option.value, option.label]));
		const locations = [
			{ type: 'country' as const, code: 'BR' },
			{ type: 'state' as const, code: 'BR:PR' },
			{ type: 'postcode' as const, code: '80000' },
			{ type: 'continent' as const, code: 'SA' },
		];

		expect(regionSummary(locations, labels, (count) => `and ${count} more`)).toBe('Brazil, Brazil — Paraná, 80000 and 1 more');
	});
});

describe('shipping method settings', () => {
	const settings = {
		title: { id: 'title', label: 'Name', type: 'text', value: 'Flat rate' },
		cost: { id: 'cost', label: 'Cost', type: 'price', value: '10' },
		ignore_discounts: { id: 'ignore_discounts', label: 'Coupons', type: 'checkbox', value: 'no' },
		tax_status: { id: 'tax_status', label: 'Tax status', type: 'select', value: 'taxable', options: { taxable: 'Taxable', none: 'None' } },
		map: { id: 'map', label: 'Map', type: 'fancy_map', value: '' },
	};

	it('becomes a settings schema the form draws', () => {
		const fields = apiSettingsSchema(settings).groups[0].fields;

		expect(fields.map((field) => [field.id, field.type, field.drawn])).toEqual([
			['title', 'text', true],
			['cost', 'text', true],
			['ignore_discounts', 'checkbox', true],
			['tax_status', 'select', true],
			['map', 'fancy_map', false],
		]);
		expect(fields[2].value).toBe(false);
		expect(fields[3].options).toEqual([
			{ value: 'taxable', label: 'Taxable' },
			{ value: 'none', label: 'None' },
		]);
	});

	it('goes back as strings, checkboxes as yes or no', () => {
		const schema = apiSettingsSchema(settings);
		const values = { ...initialValues(schema), ignore_discounts: true, cost: 12 };

		expect(apiValuesToSave(schema, values)).toEqual({ title: 'Flat rate', cost: '12', ignore_discounts: 'yes', tax_status: 'taxable' });
	});
});
