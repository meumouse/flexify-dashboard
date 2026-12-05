import { describe, expect, it } from 'vitest';
import { activeOrderFilters, cleanOrderFilters, orderFilterDefaults, orderFilterKey, orderFilterParams } from './orderFilters';

const described = [
	{
		id: 'pys_purchase',
		param: 'fd_pys_purchase',
		label: 'Purchase tracking',
		placeholder: 'Any tracking',
		options: [
			{ value: 'attention', label: 'Needs attention (3)' },
			{ value: 'tracked', label: 'Tracked (9)' },
		],
	},
];

describe('order filters of extensions', () => {
	it('keeps a filter that can be drawn', () => {
		expect(cleanOrderFilters(described)).toEqual(described);
	});

	it('drops what cannot be drawn: no id, no parameter, no option, or an id taken', () => {
		const raw = [
			...described,
			{ ...described[0] },
			{ id: '', param: 'p', label: 'x', options: described[0].options },
			{ id: 'no_param', param: '', label: 'x', options: described[0].options },
			{ id: 'no_options', param: 'p', label: 'x', options: [] },
			{ id: 'bad id', param: 'p', label: 'x', options: described[0].options },
			null,
			'text',
		];

		expect(cleanOrderFilters(raw)).toEqual(described);
		expect(cleanOrderFilters(undefined)).toEqual([]);
	});

	it('gives each filter a prefixed, empty default, so it cannot take one of the list', () => {
		expect(orderFilterKey('status')).toBe('x_status');
		expect(orderFilterDefaults(cleanOrderFilters(described))).toEqual({ x_pys_purchase: '' });
	});

	it('sends a chosen value under the parameter the extension named', () => {
		const filters = cleanOrderFilters(described);

		expect(orderFilterParams(filters, { x_pys_purchase: 'attention' })).toEqual({ fd_pys_purchase: 'attention' });
		expect(orderFilterParams(filters, { x_pys_purchase: '' })).toEqual({});
	});

	it('does not send a value that is not one of the options', () => {
		expect(orderFilterParams(cleanOrderFilters(described), { x_pys_purchase: 'anything' })).toEqual({});
	});

	it('names the filters in use', () => {
		const filters = cleanOrderFilters(described);

		expect(activeOrderFilters(filters, { x_pys_purchase: 'tracked' })).toEqual([{ key: 'x_pys_purchase', label: 'Purchase tracking: Tracked (9)' }]);
		expect(activeOrderFilters(filters, {})).toEqual([]);
	});
});
