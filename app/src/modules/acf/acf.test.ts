import { describe, expect, it } from 'vitest';
import { targetQuery } from './api';
import { isShown, lookupIn, ruleHolds } from './conditionalLogic';
import { arrange } from './layout';
import type { AcfField, AcfValues } from './types';
import { displayValue, drawnGroups, payloadOf, summaryOf } from './values';

const field = (key: string, type = 'text', extra: Partial<AcfField> = {}): AcfField => ({
	key,
	name: key,
	label: key,
	type,
	drawn: true,
	instructions: '',
	required: false,
	disabled: false,
	width: 0,
	conditional_logic: [],
	default: '',
	...extra,
});

const rule = (operator: string, value = '') => ({ field: 'f', operator, value });

describe('conditional logic', () => {
	it('compares text without minding the case', () => {
		expect(ruleHolds(rule('==', 'Red'), 'red')).toBe(true);
		expect(ruleHolds(rule('!=', 'red'), 'blue')).toBe(true);
		expect(ruleHolds(rule('!=', 'red'), 'RED')).toBe(false);
	});

	it('reads a switch as 1 or 0, the way ACF stores it', () => {
		expect(ruleHolds(rule('==', '1'), true)).toBe(true);
		expect(ruleHolds(rule('==', '1'), false)).toBe(false);
		expect(ruleHolds(rule('!=', '1'), false)).toBe(true);
	});

	it('looks for the value inside a list', () => {
		expect(ruleHolds(rule('==', 'b'), ['a', 'b'])).toBe(true);
		expect(ruleHolds(rule('!=', 'b'), ['a', 'b'])).toBe(false);
		expect(ruleHolds(rule('==contains', 'b'), ['a', 'b'])).toBe(true);
	});

	it('knows an empty value: no text, no item, a switch that is off', () => {
		expect(ruleHolds(rule('==empty'), '')).toBe(true);
		expect(ruleHolds(rule('==empty'), [])).toBe(true);
		expect(ruleHolds(rule('==empty'), false)).toBe(true);
		expect(ruleHolds(rule('==empty'), undefined)).toBe(true);
		expect(ruleHolds(rule('!=empty'), 'x')).toBe(true);
		expect(ruleHolds(rule('!=empty'), ['x'])).toBe(true);
	});

	it('matches a part of the text and a pattern', () => {
		expect(ruleHolds(rule('==contains', 'ell'), 'Hello')).toBe(true);
		expect(ruleHolds(rule('==pattern', '^h.+o$'), 'Hello')).toBe(true);
		expect(ruleHolds(rule('==pattern', '('), 'Hello')).toBe(false);
	});

	it('compares numbers, and lists by how many they hold', () => {
		expect(ruleHolds(rule('>', '3'), '10')).toBe(true);
		expect(ruleHolds(rule('<', '3'), '10')).toBe(false);
		expect(ruleHolds(rule('>', '1'), ['a', 'b'])).toBe(true);
		// Nothing typed is not "less than": the field stays hidden until there is a number.
		expect(ruleHolds(rule('<', '3'), '')).toBe(false);
	});

	it('refuses an operator it does not know', () => {
		expect(ruleHolds(rule('~~', 'x'), 'x')).toBe(false);
	});

	it('shows a field with no rules, and one whose every rule of any group holds', () => {
		const lookup = lookupIn({ a: 'x', b: true });

		expect(isShown(field('n'), lookup)).toBe(true);
		expect(isShown({ conditional_logic: [[{ field: 'a', operator: '==', value: 'x' }, { field: 'b', operator: '==', value: '1' }]] }, lookup)).toBe(true);
		expect(isShown({ conditional_logic: [[{ field: 'a', operator: '==', value: 'y' }, { field: 'b', operator: '==', value: '1' }]] }, lookup)).toBe(false);
		expect(isShown({ conditional_logic: [[{ field: 'a', operator: '==', value: 'y' }], [{ field: 'b', operator: '==', value: '1' }]] }, lookup)).toBe(true);
	});

	it('looks outside the list for a field that is not in it', () => {
		const lookup = lookupIn({ inner: 'i' }, lookupIn({ outer: 'o', inner: 'shadowed' }));

		expect(lookup('inner')).toBe('i');
		expect(lookup('outer')).toBe('o');
		expect(lookup('nowhere')).toBeUndefined();
	});
});

describe('layout', () => {
	const keys = (fields: AcfField[]) => fields.map((entry) => entry.key);

	it('is one run when there is no tab and no accordion', () => {
		expect(arrange([field('a'), field('b')])).toEqual([{ kind: 'fields', fields: [field('a'), field('b')] }]);
		expect(arrange([])).toEqual([]);
	});

	it('puts the fields after a tab inside it, and the ones before the first tab outside', () => {
		const blocks = arrange([field('before'), field('t1', 'tab'), field('a'), field('t2', 'tab'), field('b'), field('c')]);

		expect(blocks.map((block) => block.kind)).toEqual(['fields', 'tabs']);

		const tabs = blocks[1];

		expect(tabs.kind === 'tabs' && tabs.tabs.map((tab) => [tab.field.key, tab.blocks.flatMap((run) => keys(run.fields))])).toEqual([
			['t1', ['a']],
			['t2', ['b', 'c']],
		]);
	});

	it('starts a new set of tabs at a tab marked as endpoint', () => {
		const blocks = arrange([field('t1', 'tab'), field('a'), field('t2', 'tab', { endpoint: 1 }), field('b')]);

		expect(blocks.map((block) => (block.kind === 'tabs' ? block.tabs.map((tab) => tab.field.key) : block.kind))).toEqual([['t1'], ['t2']]);
	});

	it('puts the fields after an accordion inside it, until one marked as endpoint', () => {
		const blocks = arrange([field('a'), field('acc', 'accordion'), field('b'), field('end', 'accordion', { endpoint: 1 }), field('c')]);

		expect(blocks.map((block) => [block.kind, block.kind === 'tabs' ? [] : keys(block.fields)])).toEqual([
			['fields', ['a']],
			['accordion', ['b']],
			['fields', ['c']],
		]);
	});

	it('keeps an accordion inside the tab it comes after', () => {
		const blocks = arrange([field('t', 'tab'), field('a'), field('acc', 'accordion'), field('b')]);
		const tabs = blocks[0];

		expect(tabs.kind === 'tabs' && tabs.tabs[0].blocks.map((run) => [run.kind, keys(run.fields)])).toEqual([
			['fields', ['a']],
			['accordion', ['b']],
		]);
	});
});

describe('values', () => {
	const fields = [
		field('name'),
		field('tab', 'tab'),
		field('vip', 'true_false'),
		field('note', 'text', { conditional_logic: [[{ field: 'vip', operator: '==', value: '1' }]] }),
		field('map', 'google_map', { drawn: false }),
		field('locked', 'text', { disabled: true }),
		field('address', 'group', {
			sub_fields: [field('city'), field('zip', 'text', { conditional_logic: [[{ field: 'name', operator: '!=empty', value: '' }]] })],
		}),
	];

	const values: AcfValues = { name: 'Ana', vip: false, note: 'kept', map: 'x', locked: 'l', address: { city: 'Recife', zip: '50000' } };

	it('sends what is drawn, editable and showing', () => {
		expect(payloadOf(fields, values)).toEqual({ name: 'Ana', vip: false, address: { city: 'Recife', zip: '50000' } });
	});

	it('sends a field once its conditional logic shows it', () => {
		expect(payloadOf(fields, { ...values, vip: true })).toMatchObject({ note: 'kept' });
	});

	it('lets a sub field look at a field of the form', () => {
		expect(payloadOf(fields, { ...values, name: '' }).address).toEqual({ city: 'Recife' });
	});

	it('sends null for a field with nothing in the form, never undefined', () => {
		expect(payloadOf([field('gone')], {})).toEqual({ gone: null });
	});

	it('reads a value as a line of text', () => {
		const words = { yes: 'Yes', no: 'No' };
		const list = field('c', 'select', { choices: [{ value: 'r', label: 'Red' }, { value: 'b', label: 'Blue' }] });

		expect(displayValue(field('v', 'true_false'), true, words)).toBe('Yes');
		expect(displayValue(field('v', 'true_false'), null, words)).toBe('No');
		expect(displayValue(list, 'r', words)).toBe('Red');
		expect(displayValue(list, ['r', 'custom'], words)).toBe('Red, custom');
		expect(displayValue(field('p', 'password'), 'secret', words)).toBe('••••••••');
		expect(displayValue(field('d', 'date_time_picker'), '2026-03-01T14:30', words)).toBe('2026-03-01 14:30');
		expect(displayValue(field('n', 'number', { append: 'kg' }), '3', words)).toBe('3 kg');
		expect(displayValue(fields[6], values.address, words)).toBe('Recife, 50000');
		expect(displayValue(field('e'), '', words)).toBe('');
	});

	it('reads an id as the title of what it points at', () => {
		const words = { yes: 'Yes', no: 'No' };
		const refs = { post: [{ value: '7', label: 'Hello world' }], picks: [{ value: '7', label: 'Hello world' }, { value: '9', label: 'Second' }] };

		expect(displayValue(field('post', 'post_object'), '7', words, refs)).toBe('Hello world');
		expect(displayValue(field('picks', 'relationship', { many: true }), ['9', '7'], words, refs)).toBe('Second, Hello world');
		// A title that did not come with the form: the id still says something is there.
		expect(displayValue(field('cover', 'image'), '12', words, refs)).toBe('#12');
		expect(displayValue(field('post', 'post_object'), '', words, refs)).toBe('');
	});

	it('reads a link by its text, formatted text without its tags', () => {
		const words = { yes: 'Yes', no: 'No' };

		expect(displayValue(field('l', 'link'), { title: 'Docs', url: 'https://example.test', target: '' }, words)).toBe('Docs');
		expect(displayValue(field('l', 'link'), { title: '', url: 'https://example.test', target: '' }, words)).toBe('https://example.test');
		expect(displayValue(field('l', 'link'), { title: '', url: '', target: '' }, words)).toBe('');
		expect(displayValue(field('w', 'wysiwyg'), '<p>Hello <strong>there</strong></p>', words)).toBe('Hello there');
	});

	it('sends a link whole and a list of ids as it is', () => {
		const link = { title: 'Docs', url: 'https://example.test', target: '_blank' };

		expect(payloadOf([field('l', 'link'), field('picks', 'relationship', { many: true })], { l: link, picks: ['9', '7'] })).toEqual({ l: link, picks: ['9', '7'] });
	});

	it('summarizes a group without layout fields, hidden fields and what is not drawn', () => {
		expect(summaryOf(fields, values, { yes: 'Yes', no: 'No' }).map((item) => item.label)).toEqual(['name', 'vip', 'locked', 'address']);
	});
});

describe('drawnGroups', () => {
	const group = (key: string, fields: AcfField[]) => ({ key, title: key, description: '', position: 'normal', style: 'default', label_placement: 'top', instruction_placement: 'label', hide_on_screen: [], fields });

	it('leaves out a group with nothing the panel draws', () => {
		const groups = [group('drawn', [field('a')]), group('map', [field('m', 'google_map', { drawn: false })]), group('tabs', [field('t', 'tab')]), group('note', [field('n', 'message')])];

		expect(drawnGroups(groups).map((entry) => entry.key)).toEqual(['drawn', 'note']);
		expect(drawnGroups(undefined)).toEqual([]);
	});
});

describe('targetQuery', () => {
	it('names the object and writes the context the way the REST API reads an object', () => {
		const query = new URLSearchParams(targetQuery({ object: 'post', id: 0, context: { post_type: 'post', post_status: '', post_terms: { category: [3, 4] } } }));

		expect(query.get('object')).toBe('post');
		expect(query.get('id')).toBe('0');
		expect(query.get('context[post_type]')).toBe('post');
		expect(query.has('context[post_status]')).toBe(false);
		expect(query.getAll('context[post_terms][category][]')).toEqual(['3', '4']);
	});

	it('says that a draft has no term of a taxonomy, instead of leaving the taxonomy out', () => {
		const query = new URLSearchParams(targetQuery({ object: 'post', id: 7, context: { post_type: 'post', post_terms: { category: [] } } }));

		expect(query.get('context[post_terms][category]')).toBe('');
	});
});
