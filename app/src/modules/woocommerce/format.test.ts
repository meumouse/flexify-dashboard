import { describe, expect, it } from 'vitest';
import { parsePrice } from '@/shared/woo/price';
import type { Address, Coupon, Order, Product } from '@/shared/woo/types';
import { couponPayload, couponState, emptyCouponForm } from './products/couponForm';
import { emptyProductForm, productPayload, productToForm, validateProductForm } from './products/editor/productForm';
import { categoryOptions, productName, stockBadge, tagsPayload } from './products/productFormat';
import { customerName, dateRange, formatAddress, itemsCount, ordersCsv, safeHtml, totalRefunded } from './orders/orderFormat';
import { addItem, linesFromOrder, orderLinesPayload, refundLineItems, removeLine } from './orders/orderLines';
import { filtersToQuery, readFilters } from './shared/routeFilters';

/**
 * The rules of the WooCommerce screens that do not need a screen: formats, the editor payloads, the
 * order lines and the filters in the address.
 */

const toDecimal = (value: string) => parsePrice(value);
const localize = (value: string) => String(value ?? '').replace('.', ',');

const address = (overrides: Partial<Address> = {}): Address => ({
	first_name: '',
	last_name: '',
	company: '',
	address_1: '',
	address_2: '',
	city: '',
	state: '',
	postcode: '',
	country: '',
	email: '',
	phone: '',
	...overrides,
});

const order = (overrides: Partial<Order> & Pick<Order, 'id' | 'number'>): Order => ({
	status: 'processing',
	currency: 'BRL',
	date_created: '2026-10-07T12:00:00',
	total: '100.00',
	customer_id: 0,
	billing: address(),
	shipping: address(),
	line_items: [],
	...overrides,
});

const PRODUCT = {
	id: 201,
	name: 'Camiseta &amp; Cia',
	slug: 'camiseta',
	type: 'simple',
	status: 'publish',
	featured: false,
	catalog_visibility: 'visible',
	sku: 'TSH-1',
	price: '59.90',
	regular_price: '59.90',
	sale_price: '',
	stock_quantity: null,
	stock_status: 'instock',
	manage_stock: false,
	backorders: 'no',
	description: '<p>Algodão</p>',
	short_description: '',
	categories: [{ id: 10, name: 'Roupas' }],
	tags: [{ id: 3, name: 'Verão' }],
	images: [],
	attributes: [],
	dimensions: { length: '', width: '', height: '' },
} as Product;

describe('product format', () => {
	it('indents the category tree and decodes the names', () => {
		expect(
			categoryOptions([
				{ id: 11, name: 'Camisetas', slug: 'camisetas', parent: 10, count: 1 },
				{ id: 10, name: 'Roupas &amp; Acessórios', slug: 'roupas', parent: 0, count: 2 },
			]),
		).toEqual([
			{ value: '10', label: 'Roupas & Acessórios' },
			{ value: '11', label: '— Camisetas' },
		]);
	});

	it('warns about low stock before the product runs out', () => {
		expect(stockBadge({ manage_stock: true, stock_quantity: 4, stock_status: 'instock' }, 5)).toEqual({ tone: 'warning', label: 'Low stock' });
		expect(stockBadge({ manage_stock: true, stock_quantity: 40, stock_status: 'instock' }, 5)).toEqual({ tone: 'success', label: 'In stock' });
		expect(stockBadge({ manage_stock: false, stock_quantity: null, stock_status: 'outofstock' }, 5)).toEqual({ tone: 'danger', label: 'Out of stock' });
	});

	it('names a product by its number when it has no name, so a link to it is never empty', () => {
		expect(productName({ id: 8, name: 'Camiseta &amp; Boné' })).toBe('Camiseta & Boné');
		expect(productName({ id: 8168, name: '' })).toBe('Product #8168');
		expect(productName({ id: 9, name: ' <b> </b> ' })).toBe('Product #9');
		expect(productName({ id: 10 })).toBe('Product #10');
	});

	it('sends the tags the product had by id and new ones by name', () => {
		expect(tagsPayload('verão, Inverno, ', [{ id: 3, name: 'Verão' }])).toEqual([{ id: 3 }, { name: 'Inverno' }]);
	});
});

describe('product editor form', () => {
	it('sends the edited fields as the wc/v3 payload', () => {
		const form = productToForm(PRODUCT, localize);

		form.name = 'Camiseta nova';

		const sent = productPayload(form, { status: 'publish', isNew: false, existingTags: PRODUCT.tags, toDecimal });

		expect(form.regular_price).toBe('59,90');
		expect(sent.name).toBe('Camiseta nova');
		expect(sent.type).toBe('simple');
		expect(sent.status).toBe('publish');
		expect(sent.regular_price).toBe('59.90');
		// Categories travel as objects, the way the REST API expects them.
		expect(sent.categories).toEqual([{ id: 10 }]);
		expect(sent.tags).toEqual([{ id: 3 }]);
		expect(sent.dimensions).toEqual({ length: '', width: '', height: '' });
		expect(sent.stock_status).toBe('instock');
	});

	it('leaves out what the product type does not use', () => {
		const form = { ...emptyProductForm(), name: 'Kit', type: 'variable', regular_price: '10' };
		const sent = productPayload(form, { status: 'draft', isNew: true, toDecimal });

		expect(sent).not.toHaveProperty('regular_price');
		expect(sent).not.toHaveProperty('slug');
		expect(sent).not.toHaveProperty('stock_status');
	});

	it('refuses a product without a name, or on sale for more than its price', () => {
		const errors = validateProductForm({ ...emptyProductForm(), regular_price: '10', sale_price: '12' }, toDecimal);

		expect(errors.name).toBe('The product name is required.');
		expect(errors.sale_price).toBe('The sale price must be lower than the regular price.');
		expect(validateProductForm({ ...emptyProductForm(), name: 'Ok' }, toDecimal)).toEqual({});
	});
});

describe('coupons', () => {
	it('says when a coupon is expired or used up', () => {
		const coupon = { id: 1, code: 'X', amount: '10', discount_type: 'percent', status: 'publish' } as Coupon;
		const now = new Date('2026-12-01T00:00:00');

		expect(couponState(coupon, now)).toBe('active');
		expect(couponState({ ...coupon, date_expires: '2026-11-01T00:00:00' }, now)).toBe('expired');
		expect(couponState({ ...coupon, usage_limit: 2, usage_count: 2 }, now)).toBe('used-up');
		expect(couponState({ ...coupon, status: 'draft' }, now)).toBe('draft');
	});

	it('ends the expiry date at the end of the day and splits the emails', () => {
		const sent = couponPayload({ ...emptyCouponForm(), code: ' promo ', amount: '10,5', date_expires: '2026-12-31', email_restrictions: 'a@b.c, *@d.e' }, toDecimal);

		expect(sent).toMatchObject({ code: 'promo', amount: '10.5', date_expires: '2026-12-31T23:59:59', email_restrictions: ['a@b.c', '*@d.e'], usage_limit: null });
	});
});

describe('order format', () => {
	const sold = order({
		id: 1200,
		number: '1200',
		billing: address({ first_name: 'Ana', last_name: 'Souza', email: 'ana@example.com' }),
		line_items: [{ id: 1, name: 'Camiseta', product_id: 9, quantity: 2, sku: 'TSH', price: 30, subtotal: '60.00', total: '60.00' }],
		refunds: [{ id: 5, reason: '', total: '-10.00' }],
	});

	it('falls back from the customer name to the company and the email', () => {
		expect(customerName(sold)).toBe('Ana Souza');
		expect(customerName(order({ id: 1, number: '1', billing: address({ company: 'Loja XPTO' }) }))).toBe('Loja XPTO');
		expect(customerName(order({ id: 1, number: '1', billing: address({ email: 'guest@example.com' }) }))).toBe('guest@example.com');
		expect(customerName(order({ id: 1, number: '1' }))).toBe('Guest');
	});

	it('counts items and refunds as positive amounts', () => {
		expect(itemsCount(sold)).toBe(2);
		expect(totalRefunded(sold)).toBe(10);
	});

	it('drops empty address lines', () => {
		expect(formatAddress(address({ first_name: 'Ana', address_1: 'Rua 1', city: 'São Paulo', state: 'SP', postcode: '01000' }))).toEqual(['Ana', 'Rua 1', 'São Paulo, SP, 01000']);
	});

	it('strips scripts and unsafe links from note HTML', () => {
		const clean = safeHtml('<p>Oi <b>Ana</b><script>alert(1)</script><a href="javascript:alert(1)">x</a><a href="https://site.test">ok</a><img src=x onerror="alert(1)"></p>');

		expect(clean).not.toContain('script');
		expect(clean).not.toContain('javascript:');
		expect(clean).not.toContain('onerror');
		expect(clean).toContain('<b>Ana</b>');
		expect(clean).toContain('href="https://site.test"');
		expect(clean).toContain('rel="noopener noreferrer"');
	});

	it('turns the date filter into the start of the period', () => {
		const now = new Date(2026, 11, 15, 10, 30);

		expect(dateRange('', now)).toEqual({});
		expect(new Date(dateRange('7', now).after).getDate()).toBe(9);
		expect(new Date(dateRange('month', now).after).getDate()).toBe(1);
		expect(new Date(dateRange('year', now).after).getMonth()).toBe(0);
	});

	it('exports the orders as CSV with quotes escaped', () => {
		const csv = ordersCsv([{ ...sold, payment_method_title: 'Pix "rápido"' }], (slug) => slug.toUpperCase());

		expect(csv.startsWith('﻿"Order"')).toBe(true);
		expect(csv).toContain('"1200"');
		expect(csv).toContain('"PROCESSING"');
		expect(csv).toContain('"Pix ""rápido"""');
	});
});

describe('order lines', () => {
	const saved = order({
		id: 1200,
		number: '1200',
		status: 'pending',
		total: '119.80',
		line_items: [{ id: 7, name: 'Camiseta', product_id: 201, quantity: 2, sku: 'TSH-1', price: 59.9, subtotal: '119.80', total: '119.80' }],
		coupon_lines: [],
	});

	it('sends a new quantity with the line totals', () => {
		const lines = linesFromOrder(saved, localize);
		const items = lines.items.map((line) => ({ ...line, quantity: 3 }));
		const sent = orderLinesPayload({ order: saved, ...lines, items }, { decimals: 2, toDecimal });

		// WooCommerce keeps the old totals when only the quantity is sent.
		expect(sent.line_items).toEqual([{ id: 7, quantity: 3, subtotal: '179.70', total: '179.70' }]);
		expect(sent).not.toHaveProperty('coupon_lines');
	});

	it('removes a saved line with quantity zero and drops a new one', () => {
		const lines = linesFromOrder(saved, localize);
		const withNew = addItem(lines.items, { id: 9, name: 'Boné', price: '20', sku: '', type: 'simple' } as Product);

		expect(withNew).toHaveLength(2);
		expect(removeLine(withNew, withNew[1])).toHaveLength(1);

		const removed = removeLine(withNew, withNew[0]);
		const sent = orderLinesPayload({ order: saved, ...lines, items: removed }, { decimals: 2, toDecimal });

		expect(sent.line_items).toEqual([{ id: 7, quantity: 0 }, { product_id: 9, quantity: 1 }]);
	});

	it('adds one more unit instead of a second line for the same new product', () => {
		const product = { id: 9, name: 'Boné', price: '20', sku: '', type: 'simple' } as Product;

		expect(addItem(addItem([], product), product)).toMatchObject([{ product_id: 9, quantity: 2 }]);
	});

	it('sends the coupons again when items change on an order that has them', () => {
		const withCoupon = { ...saved, coupon_lines: [{ id: 3, code: 'promo' }] };
		const lines = linesFromOrder(withCoupon, localize);
		const sent = orderLinesPayload({ order: withCoupon, ...lines, items: lines.items.map((line) => ({ ...line, quantity: 1 })) }, { decimals: 2, toDecimal });

		expect(sent.coupon_lines).toEqual([{ code: 'promo' }]);
	});

	it('splits a refund over the line total and its taxes', () => {
		expect(refundLineItems([{ id: 7, quantity: 1, originalQuantity: 2, total: 100, taxes: [{ id: 1, total: '10' }] }])).toEqual([
			{ id: 7, quantity: 1, refund_total: 50, refund_tax: [{ id: 1, refund_total: 5 }] },
		]);
	});
});

describe('filters in the address', () => {
	const defaults = { status: 'any', search: '', page: 1, per_page: 20 };

	it('reads every filter, numbers as numbers, falling back on bad values', () => {
		expect(readFilters(defaults, { status: 'draft', page: '3', per_page: 'x' })).toEqual({ status: 'draft', search: '', page: 3, per_page: 20 });
	});

	it('leaves defaults and empty values out of the address', () => {
		expect(filtersToQuery(defaults, { status: 'any', search: '', page: 2, per_page: 20 })).toEqual({ page: '2' });
	});
});
