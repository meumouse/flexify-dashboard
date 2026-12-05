import { describe, expect, it } from 'vitest';
import { buildObjectFieldsUrl, changedValues, isShown, readObjectFields, valuesOf, type ExtensionField, type ExtensionFieldGroup } from './objectFields';

const field = (over: Partial<ExtensionField>): ExtensionField => ({
	id: 'code',
	type: 'text',
	label: 'Code',
	description: '',
	placeholder: '',
	disabled: false,
	options: [],
	attributes: {},
	depends_on: {},
	value: '',
	drawn: true,
	...over,
});

const groups: ExtensionFieldGroup[] = [
	{
		id: 'main',
		title: 'Main',
		fields: [field({ id: 'on', type: 'checkbox', value: false }), field({ id: 'code', value: 'A', depends_on: { on: 'yes' } }), field({ id: 'locked', value: 'x', disabled: true }), field({ id: 'odd', type: 'repeater', drawn: false })],
	},
];

describe('buildObjectFieldsUrl', () => {
	it('names the scope, the object and its type', () => {
		const url = new URL(buildObjectFieldsUrl('https://shop.test/wp-admin/', 'abc', { scope: 'term', id: 0, type: 'product_cat' }));

		expect(url.searchParams.get('page')).toBe('flexify-dashboard-object-fields');
		expect(url.searchParams.get('scope')).toBe('term');
		expect(url.searchParams.get('id')).toBe('0');
		expect(url.searchParams.get('type')).toBe('product_cat');
	});
});

describe('readObjectFields', () => {
	it('keeps the groups that have fields', () => {
		expect(readObjectFields({ groups: [...groups, { id: 'empty', title: '', fields: [] }] })).toEqual(groups);
	});

	it('answers no group for what is not the payload', () => {
		expect(readObjectFields('<!DOCTYPE html>')).toEqual([]);
		expect(readObjectFields({ success: false })).toEqual([]);
	});
});

describe('values', () => {
	it('starts from what is stored', () => {
		expect(valuesOf(groups)).toEqual({ on: false, code: 'A', locked: 'x', odd: '' });
	});

	it('shows a field only while what it depends on holds the value', () => {
		expect(isShown(groups[0]!.fields[1]!, { on: false })).toBe(false);
		expect(isShown(groups[0]!.fields[1]!, { on: true })).toBe(true);
	});

	it('sends what changed, and never a locked or an undrawn field', () => {
		expect(changedValues(groups, { on: true, code: 'A', locked: 'y', odd: 'z' })).toEqual({ on: true });
	});
});
