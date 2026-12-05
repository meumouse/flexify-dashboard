import { afterEach, describe, expect, it, vi } from 'vitest';
import { button, stubFetch } from '@/modules/users/testing';
import type { AcfField, AcfGroup } from '@/modules/acf/types';
import { cleanScreen, mountScreen, printBoot } from '@/../tests/screen';
import UserAcfGroup from './UserAcfGroup.vue';

const field = (key: string, type: string, label: string, extra: Partial<AcfField> = {}): AcfField => ({
	key,
	name: key,
	label,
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

const group: AcfGroup = {
	key: 'group_member',
	title: 'Member details',
	description: '',
	position: 'normal',
	style: 'default',
	label_placement: 'top',
	instruction_placement: 'label',
	hide_on_screen: [],
	fields: [
		field('field_name', 'text', 'Badge name', { required: true }),
		field('field_vip', 'true_false', 'VIP'),
		field('field_note', 'text', 'Lounge note', { conditional_logic: [[{ field: 'field_vip', operator: '==', value: '1' }]] }),
		field('field_color', 'select', 'Colour', { choices: [{ value: 'red', label: 'Red' }] }),
	],
};

const blank = [{ path: '/', component: { template: '<i />' } }];

afterEach(() => {
	vi.unstubAllGlobals();
	cleanScreen();
});

describe('a field group of ACF on a profile', () => {
	it('is read in a card and saved from a dialog, without the field its logic hides', async () => {
		const values = { field_name: 'Ana', field_vip: false, field_note: 'stale', field_color: 'red' };
		const sent = stubFetch(() => ({ object: 'user', id: 7, groups: [group], values, undrawn: [] }));

		printBoot();
		await mountScreen(UserAcfGroup, blank, { props: { userId: 7, group, values } });

		const card = document.querySelector('[data-acf-group="group_member"]')!;

		// What is stored is read: the choice by its label, the switch as a word, the hidden note not at all.
		expect(card.querySelector('dl')?.textContent).toContain('Ana');
		expect(card.querySelector('dl')?.textContent).toContain('Red');
		expect(card.querySelector('dl')?.textContent).toContain('No');
		expect(card.querySelector('dl')?.textContent).not.toContain('Lounge note');

		button('Edit', card).click();
		await vi.waitFor(() => expect(document.querySelector('#fd-user-acf-group_member')).not.toBeNull());

		const form = document.querySelector('#fd-user-acf-group_member')!;

		expect(form.querySelector('[data-acf-field="field_name"]')).not.toBeNull();
		expect(form.querySelector('[data-acf-field="field_note"]')).toBeNull();

		form.dispatchEvent(new Event('submit', { cancelable: true }));
		await vi.waitFor(() => expect(sent.some((request) => request.method === 'POST')).toBe(true));

		const saved = sent.find((request) => request.method === 'POST')!;

		expect(saved.url).toContain('flexify-dashboard/v1/acf/values');
		expect(saved.body).toEqual({ object: 'user', id: 7, values: { field_name: 'Ana', field_vip: false, field_color: 'red' } });
	});
});
