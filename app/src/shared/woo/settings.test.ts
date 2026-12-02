import { describe, expect, it } from 'vitest';
import { changedFields, initialValues, isFieldVisible, relativeDate, settingsTabIcon, valuesToSave, type SettingsField, type SettingsSchema } from './settings';

const field = (id: string, patch: Partial<SettingsField> = {}): SettingsField => ({
	id,
	label: id,
	type: 'text',
	value: '',
	save: { adapter: 'form_post', name: id },
	drawn: true,
	...patch,
});

const schema: SettingsSchema = {
	groups: [
		{
			id: 'inventory',
			title: 'Inventory',
			description: '',
			fields: [
				field('woocommerce_manage_stock', { type: 'checkbox', value: true }),
				field('woocommerce_notify_low_stock_amount', { type: 'integer', value: 2, visibility: { controller: 'woocommerce_manage_stock', value: true } }),
				field('woocommerce_tax_classes', { type: 'textarea', value: 'Reduced', save: { adapter: 'none' } }),
				field('woocommerce_email_font_family', { type: 'email_font_family', value: 'Helvetica', drawn: false }),
			],
		},
	],
};

describe('settings visibility', () => {
	it('follows the controller WooCommerce names', () => {
		const [, amount] = schema.groups[0].fields;

		expect(isFieldVisible(amount, { woocommerce_manage_stock: true })).toBe(true);
		expect(isFieldVisible(amount, { woocommerce_manage_stock: false })).toBe(false);
	});

	it('applies the core rules WooCommerce runs as page scripts', () => {
		const except = field('woocommerce_all_except_countries', { type: 'array' });

		expect(isFieldVisible(except, { woocommerce_allowed_countries: 'all_except' })).toBe(true);
		expect(isFieldVisible(except, { woocommerce_allowed_countries: 'all' })).toBe(false);
	});

	it('never shows a hidden field', () => {
		expect(isFieldVisible(field('x', { type: 'hidden' }), {})).toBe(false);
	});
});

describe('settings values', () => {
	it('finds what changed, comparing lists by content', () => {
		const start = initialValues(schema);
		const changed = { ...start, woocommerce_notify_low_stock_amount: 5 };

		expect(changedFields(schema, start, { ...start })).toEqual([]);
		expect(changedFields(schema, start, changed)).toEqual(['woocommerce_notify_low_stock_amount']);
	});

	it('sends every option the panel draws, and nothing it does not', () => {
		expect(Object.keys(valuesToSave(schema, initialValues(schema)))).toEqual(['woocommerce_manage_stock', 'woocommerce_notify_low_stock_amount']);
	});

	it('reads a relative date in any form', () => {
		expect(relativeDate({ number: 3, unit: 'months' })).toEqual({ number: '3', unit: 'months' });
		expect(relativeDate('')).toEqual({ number: '', unit: 'days' });
	});
});

describe('settings tab icons', () => {
	it("gives WooCommerce's tabs their own icon and extensions' tabs a common one", () => {
		expect(settingsTabIcon('shipping')).toBe('truck');
		expect(settingsTabIcon('checkout')).toBe('credit-card');
		expect(settingsTabIcon('bling')).toBe('extension');
	});
});
