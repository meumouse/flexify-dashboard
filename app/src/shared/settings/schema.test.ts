import { describe, expect, it } from 'vitest';
import { changedFields, confirmationsFor, initialValues, isFieldVisible, valuesToSave, type SettingsField, type SettingsSchema } from './schema';

const field = (id: string, extra: Partial<SettingsField> = {}): SettingsField => ({ id, label: id, type: 'text', value: '', save: { adapter: 'form_post', name: id }, drawn: true, ...extra });

const schema: SettingsSchema = {
	groups: [
		{
			id: 'front',
			title: 'Homepage',
			description: '',
			fields: [
				field('show_on_front', { type: 'radio', value: 'posts' }),
				field('page_on_front', { type: 'select', value: '0', visibility: { controller: 'show_on_front', value: 'page' } }),
				field('siteurl', { type: 'url', value: 'https://a.test', confirm: 'Careful' }),
				field('home', { type: 'url', value: 'https://a.test', confirm: 'Careful' }),
				field('note', { type: 'info', save: { adapter: 'none' } }),
			],
		},
	],
};

describe('settings schema rules', () => {
	it('starts from the values of the schema', () => {
		expect(initialValues(schema)).toMatchObject({ show_on_front: 'posts', page_on_front: '0', siteurl: 'https://a.test' });
	});

	it('shows a field only while its controller holds the value', () => {
		const page = schema.groups[0]!.fields[1]!;

		expect(isFieldVisible(page, { show_on_front: 'posts' })).toBe(false);
		expect(isFieldVisible(page, { show_on_front: 'page' })).toBe(true);
	});

	it('names what changed and sends every option field, hidden or not', () => {
		const start = initialValues(schema);
		const current = { ...start, show_on_front: 'page' };

		expect(changedFields(schema, start, current)).toEqual(['show_on_front']);
		expect(Object.keys(valuesToSave(schema, current))).toEqual(['show_on_front', 'page_on_front', 'siteurl', 'home']);
	});

	it('sends a relative date an extension marked as not saved, as WooCommerce’s control posts it itself', () => {
		const pair = field('reminder', { type: 'relative_date_selector', value: { number: '3', unit: 'days' }, save: { adapter: 'none' } });
		const display = field('cron_url', { type: 'copy_url', save: { adapter: 'none' } });
		const withPair: SettingsSchema = { groups: [{ id: 'g', title: '', description: '', fields: [pair, display] }] };

		expect(valuesToSave(withPair, { reminder: { number: '5', unit: 'days' }, cron_url: 'x' })).toEqual({ reminder: { number: '5', unit: 'days' } });
	});

	it('asks once for the warning two changed fields share, and not at all when neither changed', () => {
		const start = initialValues(schema);

		expect(confirmationsFor(schema, start, { ...start })).toEqual([]);
		expect(confirmationsFor(schema, start, { ...start, siteurl: 'https://b.test', home: 'https://b.test' })).toEqual(['Careful']);
	});
});
