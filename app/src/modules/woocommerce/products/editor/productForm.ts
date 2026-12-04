import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import { panelMetaKeys, panelsPayload, panelValues, type PanelValues, type ProductDataPanel } from '@/shared/woo/productPanels';
import type { Product, ProductAttributeValue } from '@/shared/woo/types';
import { tagsPayload } from '../productFormat';

/**
 * The product editor's form: how a `wc/v3` product becomes form fields, what makes the form invalid,
 * and how the fields become the payload `wc/v3` takes back. Pure, so the rules are tested apart from
 * the screen that draws them.
 */

export type DownloadFile = { id: string; name: string; file: string };
/** A custom field: `id` once stored, none for a new one. */
export type CustomField = { id?: number; key: string; value: string };
export type EditorImage = { id: number; src: string; alt: string };

export interface ProductForm {
	name: string;
	slug: string;
	type: string;
	status: string;
	catalog_visibility: string;
	featured: boolean;
	description: string;
	short_description: string;
	regular_price: string;
	sale_price: string;
	schedule_sale: boolean;
	date_on_sale_from: string;
	date_on_sale_to: string;
	tax_status: string;
	tax_class: string;
	sku: string;
	manage_stock: boolean;
	stock_quantity: string;
	stock_status: string;
	backorders: string;
	low_stock_amount: string;
	sold_individually: boolean;
	virtual: boolean;
	downloadable: boolean;
	weight: string;
	length: string;
	width: string;
	height: string;
	shipping_class: string;
	external_url: string;
	button_text: string;
	images: EditorImage[];
	categories: number[];
	tags: string;
	attributes: ProductAttributeValue[];
	purchase_note: string;
	menu_order: number;
	reviews_allowed: boolean;
	upsell_ids: number[];
	cross_sell_ids: number[];
	grouped_products: number[];
	downloads: DownloadFile[];
	download_limit: string;
	download_expiry: string;
	/** GTIN, UPC, EAN or ISBN. */
	global_unique_id: string;
	brands: number[];
	/** Cost of goods, as the user types it; used only with the feature on. */
	cost: string;
	custom_fields: CustomField[];
	/** Values of the extension panels, by panel and field. */
	panels: PanelValues;
}

export type ProductFormErrors = Partial<Record<'name' | 'sale_price' | 'date_on_sale_to' | 'external_url' | 'attributes', string>>;

/**
 * A new product: a simple product, saved as a draft.
 *
 * @param panels The extension panels, whose fields start with their own values.
 */
export const emptyProductForm = (panels: ProductDataPanel[] = []): ProductForm => ({
	name: '',
	slug: '',
	type: 'simple',
	status: 'draft',
	catalog_visibility: 'visible',
	featured: false,
	description: '',
	short_description: '',
	regular_price: '',
	sale_price: '',
	schedule_sale: false,
	date_on_sale_from: '',
	date_on_sale_to: '',
	tax_status: 'taxable',
	tax_class: '',
	sku: '',
	manage_stock: false,
	stock_quantity: '',
	stock_status: 'instock',
	backorders: 'no',
	low_stock_amount: '',
	sold_individually: false,
	virtual: false,
	downloadable: false,
	weight: '',
	length: '',
	width: '',
	height: '',
	shipping_class: '',
	external_url: '',
	button_text: '',
	images: [],
	categories: [],
	tags: '',
	attributes: [],
	purchase_note: '',
	menu_order: 0,
	reviews_allowed: true,
	upsell_ids: [],
	cross_sell_ids: [],
	grouped_products: [],
	downloads: [],
	download_limit: '',
	download_expiry: '',
	global_unique_id: '',
	brands: [],
	cost: '',
	custom_fields: [],
	panels: panelValues(panels),
});

const optionalNumber = (value: number | null | undefined): string => (value === null || value === undefined ? '' : String(value));

/** `-1` is how `wc/v3` says "no limit"; the form says it with an empty field. */
const limit = (value: number | undefined): string => (value === -1 || value === undefined ? '' : String(value));

/**
 * The form fields of a saved product.
 *
 * @param product The product as `wc/v3` returns it.
 * @param localize Turns an API decimal into what the user types in this store (`59.90` → `59,90`).
 * @param panels The extension panels: their values come from the product, and their meta keys stay
 *               out of the custom fields.
 */
export function productToForm(product: Product, localize: (value: string) => string, panels: ProductDataPanel[] = []): ProductForm {
	return {
		name: htmlToText(product.name),
		slug: product.slug || '',
		type: product.type || 'simple',
		status: (product.status as string) === 'auto-draft' ? 'draft' : product.status || 'draft',
		catalog_visibility: product.catalog_visibility || 'visible',
		featured: Boolean(product.featured),
		description: product.description || '',
		short_description: product.short_description || '',
		regular_price: localize(product.regular_price),
		sale_price: localize(product.sale_price),
		schedule_sale: Boolean(product.date_on_sale_from || product.date_on_sale_to),
		date_on_sale_from: product.date_on_sale_from ? String(product.date_on_sale_from).slice(0, 10) : '',
		date_on_sale_to: product.date_on_sale_to ? String(product.date_on_sale_to).slice(0, 10) : '',
		tax_status: product.tax_status || 'taxable',
		tax_class: product.tax_class || '',
		sku: product.sku || '',
		manage_stock: product.manage_stock === true,
		stock_quantity: optionalNumber(product.stock_quantity),
		stock_status: product.stock_status || 'instock',
		backorders: product.backorders || 'no',
		low_stock_amount: optionalNumber(product.low_stock_amount),
		sold_individually: Boolean(product.sold_individually),
		virtual: Boolean(product.virtual),
		downloadable: Boolean(product.downloadable),
		weight: product.weight || '',
		length: product.dimensions?.length || '',
		width: product.dimensions?.width || '',
		height: product.dimensions?.height || '',
		shipping_class: product.shipping_class || '',
		external_url: product.external_url || '',
		button_text: product.button_text || '',
		images: (product.images ?? []).map((image) => ({ id: image.id ?? 0, src: image.src, alt: image.alt || '' })),
		categories: (product.categories ?? []).map((category) => category.id),
		tags: (product.tags ?? []).map((tag) => htmlToText(tag.name)).join(', '),
		attributes: (product.attributes ?? []).map((attribute) => ({ ...attribute, options: [...(attribute.options ?? [])] })),
		purchase_note: product.purchase_note || '',
		menu_order: product.menu_order ?? 0,
		reviews_allowed: product.reviews_allowed !== false,
		upsell_ids: [...(product.upsell_ids ?? [])],
		cross_sell_ids: [...(product.cross_sell_ids ?? [])],
		grouped_products: [...(product.grouped_products ?? [])],
		downloads: (product.downloads ?? []).map((file) => ({ id: file.id || '', name: file.name || '', file: file.file || '' })),
		download_limit: limit(product.download_limit),
		download_expiry: limit(product.download_expiry),
		global_unique_id: product.global_unique_id || '',
		brands: (product.brands ?? []).map((brand) => brand.id),
		cost: localize(String(product.cost_of_goods_sold?.values?.[0]?.defined_value ?? '')),
		custom_fields: customFields(product, panelMetaKeys(panels)),
		panels: panelValues(panels, product.flexify_product_data),
	};
}

/**
 * The custom fields a person can edit: meta without the leading underscore WordPress uses for
 * hidden ones, with a value that is text. Arrays and objects belong to extensions and stay as
 * they are.
 *
 * @param product The product.
 * @param owned Meta keys an extension panel edits, left out here. The same set goes to every call
 *              for a product: a key missing from the form but present before reads as removed.
 */
export function customFields(product: Pick<Product, 'meta_data'>, owned: ReadonlySet<string> = new Set()): CustomField[] {
	return (product.meta_data ?? [])
		.filter((meta) => !meta.key.startsWith('_') && !owned.has(meta.key) && (typeof meta.value === 'string' || typeof meta.value === 'number'))
		.map((meta) => ({ id: meta.id, key: meta.key, value: String(meta.value) }));
}

/**
 * Custom fields as `wc/v3` takes them: new and changed ones, and the removed ones with a `null`
 * value, which is how WooCommerce deletes a meta entry.
 *
 * @param before The fields the product had.
 * @param after The fields in the form.
 */
export function customFieldsPayload(before: CustomField[], after: CustomField[]): { id?: number; key: string; value: string | null }[] {
	const kept = new Set(after.filter((field) => field.id).map((field) => field.id));
	const previous = new Map(before.map((field) => [field.id, field]));
	const changed = after
		.filter((field) => field.key.trim())
		.filter((field) => {
			const old = field.id ? previous.get(field.id) : undefined;

			return !old || old.key !== field.key || old.value !== field.value;
		})
		.map((field) => ({ ...(field.id ? { id: field.id } : {}), key: field.key.trim(), value: field.value }));
	const removed = before.filter((field) => field.id && !kept.has(field.id)).map((field) => ({ id: field.id, key: field.key, value: null }));

	return [...changed, ...removed];
}

/** What the product type turns on and off in the form. */
export function productShape(form: Pick<ProductForm, 'type' | 'virtual' | 'downloadable'>) {
	const isVariable = form.type === 'variable';
	const isExternal = form.type === 'external';
	const isGrouped = form.type === 'grouped';

	return {
		isVariable,
		isExternal,
		isGrouped,
		hasPrice: !isVariable && !isGrouped,
		hasInventory: !isExternal && !isGrouped,
		hasShipping: !form.virtual && !isExternal && !isGrouped,
		/** Files of variable products live on the variations. */
		hasDownloads: form.downloadable && form.type === 'simple',
	};
}

/**
 * What is wrong with the form, field by field; empty when it can be saved.
 *
 * @param form The form.
 * @param toDecimal Turns a typed amount into a decimal string.
 */
export function validateProductForm(form: ProductForm, toDecimal: (value: string) => string): ProductFormErrors {
	const errors: ProductFormErrors = {};
	const { hasPrice, isExternal } = productShape(form);

	if (!form.name.trim()) {
		errors.name = __('The product name is required.');
	}

	if (hasPrice && form.sale_price !== '' && form.regular_price !== '' && Number(toDecimal(form.sale_price)) >= Number(toDecimal(form.regular_price))) {
		errors.sale_price = __('The sale price must be lower than the regular price.');
	}

	if (form.schedule_sale && form.date_on_sale_from && form.date_on_sale_to && form.date_on_sale_to < form.date_on_sale_from) {
		errors.date_on_sale_to = __('The end date must be after the start date.');
	}

	if (isExternal && form.external_url && !/^https?:\/\//i.test(form.external_url)) {
		errors.external_url = __('Enter a valid URL starting with http:// or https://.');
	}

	if (form.attributes.some((attribute) => !attribute.id && !String(attribute.name).trim())) {
		errors.attributes = __('Give every custom attribute a name.');
	}

	return errors;
}

/** Files as `wc/v3` takes them: rows without a URL dropped, a missing name taken from the file. */
export function downloadsPayload(files: DownloadFile[]): Record<string, unknown>[] {
	return files
		.filter((file) => file.file.trim())
		.map((file) => ({ ...(file.id ? { id: file.id } : {}), name: file.name.trim() || file.file.split('/').pop(), file: file.file.trim() }));
}

/**
 * The `wc/v3` payload of the form. Fields the product type does not use are left out, so saving a
 * variable product never writes a price on the parent.
 *
 * @param form The form.
 * @param context `status` to save with, `isNew` (a new product has no slug yet), the tags the
 *                product had (sent back by id) and `toDecimal` for amounts.
 */
export function productPayload(
	form: ProductForm,
	context: {
		status: string;
		isNew: boolean;
		existingTags?: { id: number; name: string }[];
		toDecimal: (value: string) => string;
		/** Whether cost of goods is on in the store. */
		cogs?: boolean;
		/** The custom fields the product had, to tell what was removed. */
		existingFields?: CustomField[];
		/** The extension panels and their values when the form was filled, to send only what changed. */
		panels?: ProductDataPanel[];
		existingPanels?: PanelValues;
	},
): Record<string, unknown> {
	const { isVariable, isExternal, isGrouped, hasPrice, hasInventory, hasDownloads } = productShape(form);
	const { toDecimal } = context;

	const payload: Record<string, unknown> = {
		name: form.name.trim(),
		type: form.type,
		status: context.status,
		catalog_visibility: form.catalog_visibility,
		featured: form.featured,
		description: form.description,
		short_description: form.short_description,
		sku: form.sku.trim(),
		tax_status: form.tax_status,
		tax_class: form.tax_class,
		sold_individually: form.sold_individually,
		virtual: form.virtual,
		downloadable: form.downloadable,
		weight: String(form.weight || ''),
		dimensions: { length: String(form.length || ''), width: String(form.width || ''), height: String(form.height || '') },
		shipping_class: form.shipping_class,
		images: form.images.map((image, position) => ({ id: image.id, position })),
		categories: form.categories.map((id) => ({ id })),
		tags: tagsPayload(form.tags, context.existingTags),
		attributes: form.attributes.map((attribute, position) => ({
			...(attribute.id ? { id: attribute.id } : {}),
			name: String(attribute.name || '').trim(),
			position,
			visible: Boolean(attribute.visible),
			variation: isVariable && Boolean(attribute.variation),
			options: attribute.options,
		})),
		purchase_note: form.purchase_note,
		menu_order: Number(form.menu_order) || 0,
		reviews_allowed: form.reviews_allowed,
		upsell_ids: form.upsell_ids,
		cross_sell_ids: form.cross_sell_ids,
		global_unique_id: form.global_unique_id.trim(),
		brands: form.brands.map((id) => ({ id })),
		meta_data: customFieldsPayload(context.existingFields ?? [], form.custom_fields),
	};

	const panels = panelsPayload(context.panels ?? [], context.existingPanels ?? {}, form.panels);

	if (panels) {
		payload.flexify_product_data = panels;
	}

	if (context.cogs && hasPrice) {
		payload.cost_of_goods_sold = { values: form.cost.trim() === '' ? [] : [{ defined_value: Number(toDecimal(form.cost)) || 0 }] };
	}

	if (isGrouped) {
		payload.grouped_products = form.grouped_products;
	}

	if (hasDownloads) {
		payload.downloads = downloadsPayload(form.downloads);
		payload.download_limit = form.download_limit === '' ? -1 : Number(form.download_limit);
		payload.download_expiry = form.download_expiry === '' ? -1 : Number(form.download_expiry);
	}

	if (!context.isNew && form.slug.trim()) {
		payload.slug = form.slug.trim();
	}

	if (hasPrice) {
		payload.regular_price = toDecimal(form.regular_price);
		payload.sale_price = toDecimal(form.sale_price);
		payload.date_on_sale_from = form.schedule_sale && form.date_on_sale_from ? `${form.date_on_sale_from}T00:00:00` : '';
		payload.date_on_sale_to = form.schedule_sale && form.date_on_sale_to ? `${form.date_on_sale_to}T23:59:59` : '';
	}

	if (isExternal) {
		payload.external_url = form.external_url.trim();
		payload.button_text = form.button_text.trim();
	}

	if (hasInventory) {
		payload.manage_stock = form.manage_stock;

		if (form.manage_stock) {
			payload.stock_quantity = form.stock_quantity === '' ? null : Number(form.stock_quantity);
			payload.backorders = form.backorders;
			payload.low_stock_amount = form.low_stock_amount === '' ? null : Number(form.low_stock_amount);
		} else if (!isVariable) {
			payload.stock_status = form.stock_status;
		}
	}

	return payload;
}
