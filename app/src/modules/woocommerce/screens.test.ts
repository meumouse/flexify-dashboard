import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { useConfirmStore } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import type { Address, Order, Product } from '@/shared/woo/types';
import ProductEditor from './products/editor/ProductEditor.vue';
import ProductsList from './products/ProductsList.vue';
import { useHiddenColumns } from './shared/useHiddenColumns';
import OrderEditor from './orders/OrderEditor.vue';
import OrderPrint from './orders/OrderPrint.vue';
import OrdersBoard from './orders/OrdersBoard.vue';
import OrdersList from './orders/OrdersList.vue';
import { button, field, mountWoo, printWooPage, settle, STORE, stubFetch, typeInto } from './testing';

/**
 * The WooCommerce screens against a stubbed REST API: what they ask for, what they draw, and what
 * they send back. The behaviours the React screens were tested for, on the Vue ones.
 */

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

const product = (overrides: Partial<Product> & Pick<Product, 'id' | 'name'>): Product =>
	({
		slug: '',
		type: 'simple',
		status: 'publish',
		featured: false,
		catalog_visibility: 'visible',
		sku: '',
		price: '10',
		regular_price: '10',
		sale_price: '',
		stock_quantity: null,
		stock_status: 'instock',
		manage_stock: false,
		backorders: 'no',
		categories: [],
		tags: [],
		images: [],
		...overrides,
	}) as Product;

const PRODUCTS = [product({ id: 1, name: 'Camiseta', sku: 'TSH-1' }), product({ id: 2, name: 'Tênis', sku: 'SNK-2', status: 'draft', stock_status: 'outofstock' })];
const PRODUCT_SUMMARY = { total: 2, publish: 1, draft: 1, pending: 0, private: 0, trash: 0, outofstock: 1, lowstock: 0 };

const ORDERS: Order[] = [
	{
		id: 1200,
		number: '1200',
		status: 'processing',
		currency: 'BRL',
		date_created: '2026-10-07T12:00:00',
		total: '100.00',
		customer_id: 0,
		billing: address({ first_name: 'Ana', last_name: 'Souza', email: 'ana@example.com' }),
		shipping: address(),
		line_items: [{ id: 1, name: 'Camiseta', product_id: 9, quantity: 2, sku: 'TSH', price: 30, subtotal: '60.00', total: '60.00' }],
		refunds: [{ id: 5, reason: '', total: '-10.00' }],
	},
	{
		id: 1199,
		number: '1199',
		status: 'pending',
		currency: 'BRL',
		date_created: '2026-10-06T12:00:00',
		total: '50.00',
		customer_id: 0,
		billing: address({ company: 'Loja XPTO' }),
		shipping: address(),
		line_items: [],
	},
];
const ORDER_SUMMARY = { total: 2, counts: { pending: 1, processing: 1, 'on-hold': 0 }, period: { net_revenue: 190, orders_count: 2 } };

const text = () => document.body.textContent ?? '';

beforeEach(() => printWooPage());

afterEach(() => {
	vi.unstubAllGlobals();
	document.body.innerHTML = '';
	window.localStorage.clear();
});

describe('products list', () => {
	const stub = () =>
		stubFetch(({ url }) => {
			if (url.pathname.endsWith('products/summary')) return PRODUCT_SUMMARY;
			if (url.pathname.includes('products/categories') || url.pathname.includes('products/tags')) return [];

			const status = url.searchParams.get('status');

			return PRODUCTS.filter((item) => !status || status === 'any' || item.status === status);
		});

	it('shows the counters and the catalog rows', async () => {
		stub();
		await mountWoo(ProductsList);

		expect(text()).toContain('Camiseta');
		expect(text()).toContain('Tênis');

		const totals = [...document.querySelectorAll('[data-fd-component="stat-strip"] li')].find((item) => item.textContent?.includes('Total products'));

		expect(totals?.textContent).toContain('2');
		expect(button(/^Drafts/)).toBeTruthy();
	});

	it('sends the status filter to the API and keeps it in the address', async () => {
		const sent = stub();
		const { router } = await mountWoo(ProductsList);

		button(/^Drafts/).click();
		await settle();

		expect(sent.some((request) => request.url.pathname.endsWith('wc/v3/products') && request.url.searchParams.get('status') === 'draft')).toBe(true);
		expect(router.currentRoute.value.query.status).toBe('draft');
		expect(text()).not.toContain('Camiseta');
	});

	it('remembers the hidden columns in the browser', () => {
		const first = useHiddenColumns('fd-products-hidden-columns', ['categories', 'price']);

		first.toggle('categories');

		expect(window.localStorage.getItem('fd-products-hidden-columns')).toBe('["categories"]');
		expect(useHiddenColumns('fd-products-hidden-columns', ['categories', 'price']).hidden.value).toEqual(['categories']);
	});
});

describe('product editor', () => {
	const EDITED = product({ id: 201, name: 'Camiseta', regular_price: '59.90', price: '59.90', categories: [{ id: 10, name: 'Roupas' }], dimensions: { length: '', width: '', height: '' } });

	const stub = () =>
		stubFetch(({ url, method }) => {
			if (/products\/201$/.test(url.pathname)) return method === 'PUT' ? EDITED : EDITED;
			if (url.pathname.includes('products/categories') || url.pathname.includes('shipping_classes') || url.pathname.includes('products/attributes')) return [];

			return [];
		});

	const routes = [{ path: '/product/:id', component: ProductEditor }];

	it('opens the product of the address and sends the edited fields', async () => {
		const sent = stub();

		await mountWoo(ProductEditor, { routes, path: '/product/201' });

		const name = field('Product name');

		expect(name.value).toBe('Camiseta');

		typeInto(name, 'Camiseta nova');
		await nextTick();
		button('Update').click();
		await settle();

		const put = sent.find((request) => request.method === 'PUT');

		expect(put?.url.pathname).toContain('wc/v3/products/201');
		expect(put?.body).toMatchObject({ name: 'Camiseta nova', type: 'simple', status: 'publish', regular_price: '59.90', categories: [{ id: 10 }] });
	});

	it('refuses to save a product without a name', async () => {
		const sent = stub();

		await mountWoo(ProductEditor, { routes, path: '/product/201' });

		typeInto(field('Product name'), '');
		await nextTick();
		button('Update').click();
		await settle();

		expect(text()).toContain('The product name is required.');
		expect(sent.some((request) => request.method === 'PUT')).toBe(false);
	});
});

describe('orders list', () => {
	const stub = () =>
		stubFetch(({ url }) => {
			if (url.pathname.endsWith('orders/summary')) return ORDER_SUMMARY;

			const status = url.searchParams.get('status');

			return ORDERS.filter((item) => !status || status === 'any' || item.status === status);
		});

	it('shows the counters, the revenue of the period and the rows', async () => {
		stub();
		await mountWoo(OrdersList);

		expect(text()).toContain('#1200');
		expect(text()).toContain('Ana Souza');
		expect(text()).toContain('R$ 190,00');
		expect(text()).toContain('R$ 10,00 refunded');
	});

	it('sends the status filter to the API and keeps it in the address', async () => {
		const sent = stub();
		const { router } = await mountWoo(OrdersList);

		button(/^Pagamento pendente/).click();
		await settle();

		expect(sent.some((request) => request.url.pathname.endsWith('wc/v3/orders') && request.url.searchParams.get('status') === 'pending')).toBe(true);
		expect(router.currentRoute.value.query.status).toBe('pending');
		expect(text()).not.toContain('#1200');
	});

	it('opens the quick preview with the order items', async () => {
		stub();
		await mountWoo(OrdersList);

		button('Quick preview of order #1200').click();
		await settle();

		const dialog = [...document.querySelectorAll('dialog')].find((element) => element.textContent?.includes('Order #1200'));

		expect(dialog?.open).toBe(true);
		expect(dialog?.textContent).toContain('Camiseta');
	});
});

describe('orders board', () => {
	it('moves an order to the column it is dropped on, after asking', async () => {
		const sent = stubFetch(({ url, method }) => (method === 'PUT' ? ORDERS[0] : ORDERS.filter((item) => item.status === url.searchParams.get('status'))));

		await mountWoo(OrdersBoard, { props: { params: {}, counts: {} } });

		const card = [...document.querySelectorAll('li[draggable="true"]')].find((item) => item.textContent?.includes('#1200')) as HTMLElement;
		const target = document.querySelector('section[aria-label="Concluído"]') as HTMLElement;

		card.dispatchEvent(new Event('dragstart', { bubbles: true }));
		await nextTick();
		target.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
		target.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
		await nextTick();

		const confirm = useConfirmStore();

		expect(confirm.pending?.title).toBe('Move order #1200 to Concluído?');
		confirm.answer(true);
		await settle();

		const put = sent.filter((request) => request.method === 'PUT');

		expect(put).toHaveLength(1);
		expect(put[0].url.pathname).toContain('orders/1200');
		expect(put[0].body).toEqual({ status: 'completed' });
	});
});

describe('printed order', () => {
	const shop = { name: 'Loja Teste', address: ['Rua das Flores, 10', '01000-000 São Paulo'], email: 'loja@site.test' };
	const routes = [{ path: '/order/:id/print', component: OrderPrint }];

	beforeEach(() => {
		printWooPage({ ...STORE, store: shop });
		stubFetch(({ url }) => (/orders\/1200$/.test(url.pathname) ? ORDERS[0] : []));
	});

	it('puts the shop, the customer, the items and the total on the sheet', async () => {
		await mountWoo(OrderPrint, { routes, path: '/order/1200/print' });

		expect(text()).toContain('Loja Teste');
		expect(text()).toContain('Rua das Flores, 10');
		expect(text()).toContain('Ana Souza');
		expect(text()).toContain('Camiseta');
		expect(text()).toContain('Refunded');
	});

	it('says a server failure as one, with another try, and "not found" only when the API says so', async () => {
		const failure = (status: number, code: string) => new Response(JSON.stringify({ code, message: `HTTP ${status}` }), { status, headers: { 'Content-Type': 'application/json' } });

		stubFetch(({ url }) => (/orders\/1200$/.test(url.pathname) ? failure(502, 'bad_gateway') : []));
		await mountWoo(OrderPrint, { routes, path: '/order/1200/print' });

		expect(text()).toContain('The order could not be loaded.');
		expect(text()).toContain('Try again');
		expect(text()).not.toContain('Order not found');

		stubFetch(({ url }) => (/orders\/1200$/.test(url.pathname) ? failure(404, 'woocommerce_rest_shop_order_invalid_id') : []));
		await mountWoo(OrderPrint, { routes, path: '/order/1200/print' });

		expect(text()).toContain('Order not found');
	});

	it('keeps the sheet light while printing in the dark scheme', async () => {
		document.documentElement.classList.add('dark');
		await mountWoo(OrderPrint, { routes, path: '/order/1200/print' });

		window.dispatchEvent(new Event('beforeprint'));
		expect(document.documentElement.classList.contains('dark')).toBe(false);

		window.dispatchEvent(new Event('afterprint'));
		expect(document.documentElement.classList.contains('dark')).toBe(true);

		document.documentElement.classList.remove('dark');
	});
});

describe('order editor', () => {
	const ORDER: Order = {
		...ORDERS[0],
		status: 'pending',
		total: '119.80',
		refunds: [],
		line_items: [{ id: 7, name: 'Camiseta', product_id: 201, quantity: 2, sku: 'TSH-1', price: 59.9, subtotal: '119.80', total: '119.80' }],
		coupon_lines: [],
	};

	it('sends the new quantity with the line totals', async () => {
		const sent = stubFetch(({ url }) => (/orders\/1200$/.test(url.pathname) ? ORDER : []));

		await mountWoo(OrderEditor, { routes: [{ path: '/order/:id/edit', component: OrderEditor }, { path: '/order/:id', component: OrderEditor }], path: '/order/1200/edit' });

		const quantity = document.querySelector('input[aria-label="Quantity"]') as HTMLInputElement;

		typeInto(quantity, '3');
		await nextTick();
		button('Save items').click();
		await settle();

		const put = sent.find((request) => request.method === 'PUT');

		// WooCommerce keeps the old totals when only the quantity is sent.
		expect(put?.body?.line_items).toEqual([{ id: 7, quantity: 3, subtotal: '179.70', total: '179.70' }]);
	});

	it('does not create an order without items', async () => {
		const sent = stubFetch(() => []);

		await mountWoo(OrderEditor, { routes: [{ path: '/new', component: OrderEditor }], path: '/new' });

		button('Create order').click();
		await settle();

		expect(useToasts().toasts.some((toast) => toast.message === 'Add at least one product to the order.')).toBe(true);
		expect(sent.some((request) => request.method === 'POST')).toBe(false);
	});
});
