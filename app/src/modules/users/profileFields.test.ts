import { describe, expect, it } from 'vitest';
import { displayValue, emptyField, keyFromLabel, missingLabels, moveField, optionsFromText, optionsToText, valuesOf, type ProfileFieldValue } from './profileFields';

describe('profile field keys', () => {
	it('come out of the label as a meta key the server accepts', () => {
		expect(keyFromLabel('Data de nascimento')).toBe('data_de_nascimento');
		expect(keyFromLabel('  CPF / CNPJ  ')).toBe('cpf_cnpj');
		expect(keyFromLabel('Profissão')).toBe('profissao');
		expect(keyFromLabel('___')).toBe('');
	});
});

describe('list options', () => {
	it('are one per line, without blanks or repeats', () => {
		expect(optionsFromText('Gold\n\n Silver \nGold')).toEqual([
			{ value: 'Gold', label: 'Gold' },
			{ value: 'Silver', label: 'Silver' },
		]);
	});

	it('go back to the text they came from', () => {
		expect(optionsToText(optionsFromText('Gold\nSilver'))).toBe('Gold\nSilver');
	});
});

describe('field order', () => {
	it('moves a field one step and stops at the ends', () => {
		const list = ['a', 'b', 'c'];

		expect(moveField(list, 0, 1)).toEqual(['b', 'a', 'c']);
		expect(moveField(list, 2, -1)).toEqual(['a', 'c', 'b']);
		expect(moveField(list, 0, -1)).toBe(list);
		expect(moveField(list, 2, 1)).toBe(list);
	});
});

describe('a user’s values', () => {
	const field = (extra: Partial<ProfileFieldValue>): ProfileFieldValue => ({ ...emptyField(), value: '', ...extra });

	it('are text, and a boolean for a toggle', () => {
		expect(valuesOf([field({ key: 'cpf', value: '123' }), field({ key: 'vip', type: 'toggle', value: true }), field({ key: 'news', type: 'toggle', value: '' })])).toEqual({ cpf: '123', vip: true, news: false });
	});
});

describe('profile completion', () => {
	it('names what is missing, in order', () => {
		const completion = { percent: 33, checks: [{ id: 'name', label: 'Name', done: true }, { id: 'phone', label: 'Phone', done: false }, { id: 'billing', label: 'Billing address', done: false }] };

		expect(missingLabels(completion)).toEqual(['Phone', 'Billing address']);
	});
});

describe('a value as it is read', () => {
	const words = { yes: 'Yes', no: 'No' };
	const field = (extra: Partial<ProfileFieldValue> = {}): ProfileFieldValue => ({ ...emptyField(), value: '', ...extra });

	it('is the label of the choice, a word for a switch, and nothing when empty', () => {
		const state = field({ type: 'select', options: [{ value: 'PE', label: 'Pernambuco' }] });

		expect(displayValue(state, 'PE', words)).toBe('Pernambuco');
		expect(displayValue(state, 'XX', words)).toBe('XX');
		expect(displayValue(field({ type: 'toggle' }), true, words)).toBe('Yes');
		expect(displayValue({ ...field(), type: 'checkbox' }, '', words)).toBe('No');
		expect(displayValue(field(), '  ', words)).toBeNull();
		expect(displayValue(field({ type: 'date' }), '2026-01-10', words)).toContain('2026');
	});
});
