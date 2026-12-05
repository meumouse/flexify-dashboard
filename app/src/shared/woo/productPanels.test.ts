import { describe, expect, it } from 'vitest';
import { customFields, productPayload, productToForm } from '@/modules/woocommerce/products/editor/productForm';
import type { SettingsField } from '@/shared/settings/schema';
import { groupShowsFor, panelMetaKeys, panelShowsFor, panelsPayload, panelValues, type ProductDataPanel } from './productPanels';
import type { Product } from './types';

/** A field as the PHP side prints it. */
const field = (id: string, overrides: Partial<SettingsField> = {}): SettingsField => ({
	id,
	label: id,
	type: 'text',
	value: '',
	save: { adapter: 'form_post' },
	drawn: true,
	...overrides,
});

const PANEL: ProductDataPanel = {
	id: 'installments',
	title: 'Parcelas',
	show: [],
	hide: ['grouped'],
	notices: [],
	groups: [
		{
			id: 'discounts',
			title: 'Descontos',
			description: '',
			fields: [
				field('enable_discount', { type: 'checkbox', value: false }),
				field('discount_amount', { type: 'number', visibility: { controller: 'enable_discount', value: true } }),
				field('discount_gateway', { type: 'select', disabled: true }),
				field('discount_picker', { type: 'color_wheel', drawn: false }),
			],
		},
	],
};

const PRODUCT = {
	id: 7,
	name: 'Camiseta',
	type: 'simple',
	meta_data: [
		{ id: 1, key: 'enable_discount', value: 'yes' },
		{ id: 2, key: 'color', value: 'azul' },
	],
	flexify_product_data: { installments: { enable_discount: true, discount_amount: '10' } },
} as unknown as Product;

const toDecimal = (value: string) => String(value ?? '').replace(',', '.');
const localize = (value: string) => String(value ?? '');

describe('product data panels', () => {
	it('follow the classes of their tab to show for a product type', () => {
		expect(panelShowsFor(PANEL, 'simple')).toBe(true);
		expect(panelShowsFor(PANEL, 'grouped')).toBe(false);
		expect(panelShowsFor({ ...PANEL, show: ['variable'], hide: [] }, 'simple')).toBe(false);
		expect(panelShowsFor({ ...PANEL, show: ['variable'], hide: [] }, 'variable')).toBe(true);
	});

	it('keep a group to the product types it names', () => {
		const [group] = PANEL.groups;

		expect(groupShowsFor(group, 'simple')).toBe(true);
		expect(groupShowsFor({ ...group, show: [] }, 'simple')).toBe(true);
		expect(groupShowsFor({ ...group, show: ['subscription'] }, 'subscription')).toBe(true);
		expect(groupShowsFor({ ...group, show: ['subscription'] }, 'variable-subscription')).toBe(false);
	});

	it('start with the stored values, and with the field values where nothing is stored', () => {
		expect(panelValues([PANEL], PRODUCT.flexify_product_data)).toEqual({
			installments: { enable_discount: true, discount_amount: '10', discount_gateway: '', discount_picker: '' },
		});
		expect(panelValues([PANEL])).toEqual({ installments: { enable_discount: false, discount_amount: '', discount_gateway: '', discount_picker: '' } });
	});

	it('send only what changed and can be saved', () => {
		const start = panelValues([PANEL], PRODUCT.flexify_product_data);

		expect(panelsPayload([PANEL], start, start)).toBeNull();
		expect(
			panelsPayload([PANEL], start, {
				installments: { ...start.installments, discount_amount: '15', discount_gateway: 'pix', discount_picker: '#fff' },
			}),
		).toEqual({ installments: { discount_amount: '15' } });
	});

	it('keep the meta keys they own out of the custom fields, without deleting them on save', () => {
		const owned = panelMetaKeys([PANEL]);
		const form = productToForm(PRODUCT, localize, [PANEL]);

		expect(customFields(PRODUCT, owned)).toEqual([{ id: 2, key: 'color', value: 'azul' }]);
		expect(form.custom_fields.map((custom) => custom.key)).toEqual(['color']);

		form.panels = { installments: { ...form.panels.installments, enable_discount: false } };

		const sent = productPayload(form, {
			status: 'publish',
			isNew: false,
			toDecimal,
			existingFields: customFields(PRODUCT, owned),
			panels: [PANEL],
			existingPanels: panelValues([PANEL], PRODUCT.flexify_product_data),
		});

		expect(sent.meta_data).toEqual([]);
		expect(sent.flexify_product_data).toEqual({ installments: { enable_discount: false } });
	});
});
