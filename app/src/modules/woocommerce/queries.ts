import { useMutation, useQuery, useQueryCache, type EntryKey } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useApi, useNamespace } from '@/core/api';
import { errorMessage } from '@/core/errors';
import { useToasts } from '@/composables/useToasts';
import { useSessionStore } from '@/stores/session';
import type {
	Attribute,
	BulkResult,
	Category,
	Country,
	Coupon,
	Option,
	Order,
	OrderContext,
	OrderNote,
	OrdersSummary,
	Product,
	ProductsSummary,
	Tag,
	Variation,
} from '@/shared/woo/types';
import { cleanParams, fetchAll, useWooApi, withQuery } from './api';
import { refreshQueries } from '@/core/queries';
import { buildOrderColumnsUrl, readOrderColumns, type OrderColumns } from './orders/orderColumns';

/**
 * Server data of the WooCommerce screens, cached by Pinia Colada.
 *
 * Keys follow `['woo', <resource>, …]`, the keys of the React screens, so a mutation invalidates a
 * whole resource with `['woo', 'products']` without knowing the filters in use: a key is a prefix
 * of every key that starts with it.
 */

type Params = Record<string, string | number | boolean>;

export const wooKeys = {
	all: ['woo'],
	products: (params: Params) => ['woo', 'products', params],
	productsRoot: ['woo', 'products'],
	product: (id: number) => ['woo', 'product', id],
	summary: ['woo', 'products-summary'],
	variations: (productId: number) => ['woo', 'variations', productId],
	categories: ['woo', 'categories'],
	tags: (params: Params) => ['woo', 'tags', params],
	tagsRoot: ['woo', 'tags'],
	attributes: ['woo', 'attributes'],
	coupons: (params: Params) => ['woo', 'coupons', params],
	couponsRoot: ['woo', 'coupons'],
	shippingClasses: ['woo', 'shipping-classes'],
	brands: ['woo', 'brands'],
	reviews: (params: Params) => ['woo', 'reviews', params],
	reviewsRoot: ['woo', 'reviews'],
	stock: (params: Params) => ['woo', 'stock', params],
	stockRoot: ['woo', 'stock'],
} satisfies Record<string, EntryKey | ((...args: never[]) => EntryKey)>;

export const orderKeys = {
	orders: (params: Params) => ['woo', 'orders', params],
	ordersRoot: ['woo', 'orders'],
	order: (id: number) => ['woo', 'order', id],
	context: (id: number) => ['woo', 'order-context', id],
	notes: (id: number) => ['woo', 'order-notes', id],
	siblings: (id: number) => ['woo', 'order-siblings', id],
	summary: (params: Params) => ['woo', 'orders-summary', params],
	summaryRoot: ['woo', 'orders-summary'],
	countries: ['woo', 'countries'],
} satisfies Record<string, EntryKey | ((...args: never[]) => EntryKey)>;

/** The product fields the list, the quick edit and the variations need, and nothing else. */
export const PRODUCT_FIELDS = [
	'id',
	'name',
	'slug',
	'permalink',
	'date_created',
	'date_modified',
	'type',
	'status',
	'featured',
	'catalog_visibility',
	'sku',
	'price',
	'regular_price',
	'sale_price',
	'price_html',
	'on_sale',
	'stock_quantity',
	'stock_status',
	'manage_stock',
	'backorders',
	'categories',
	'tags',
	'images',
	'variations',
	'total_sales',
	'weight',
	'dimensions',
	'shipping_class',
	'date_on_sale_from',
	'date_on_sale_to',
].join(',');

export const ORDER_FIELDS = [
	'id',
	'number',
	'status',
	'currency',
	'currency_symbol',
	'date_created',
	'date_paid',
	'total',
	'total_tax',
	'shipping_total',
	'discount_total',
	'customer_id',
	'customer_note',
	'billing',
	'shipping',
	'payment_method',
	'payment_method_title',
	'line_items',
	'shipping_lines',
	'fee_lines',
	'coupon_lines',
	'refunds',
	'created_via',
	// WooCommerce Subscriptions: parent, renewal, switch or resubscribe (`SubscriptionOrders`).
	'flexify_subscription_relation',
].join(',');

/** A page of a list route: its rows and the total from `X-WP-Total`. */
export interface ListPage<T> {
	items: T[];
	total: number;
	totalPages: number;
}

/** Filters of the products list, as the address bar keeps them. */
export interface ProductListParams {
	page: number;
	per_page: number;
	status: string;
	orderby: string;
	order: string;
	search?: string;
	category?: string;
	type?: string;
	stock_status?: string;
	featured?: string;
	low_stock?: string;
	tag?: string;
	brand?: string;
	min_price?: string;
	max_price?: string;
}

/**
 * The products list. Low stock has no `wc/v3` filter, so it falls back to the Analytics route, which
 * takes the same parameters.
 *
 * @param filters The list filters (reactive).
 */
export function useProducts(filters: MaybeRefOrGetter<ProductListParams>) {
	const { wc } = useWooApi();
	const analytics = useNamespace('wc-analytics');

	const params = () => {
		const value = toValue(filters);

		return cleanParams({
			page: value.page,
			per_page: value.per_page,
			status: value.status,
			orderby: value.orderby,
			order: value.order,
			_fields: PRODUCT_FIELDS,
			search: value.search,
			category: value.category,
			type: value.type,
			stock_status: value.stock_status,
			tag: value.tag,
			brand: value.brand,
			min_price: value.min_price,
			max_price: value.max_price,
			featured: value.featured === '1' ? 'true' : '',
			low_in_stock: value.low_stock === '1' ? 'true' : '',
		});
	};

	return useQuery<ListPage<Product>>({
		key: () => wooKeys.products(params()),
		query: () => {
			const current = params();

			return current.low_in_stock ? analytics.requestPage<Product>(withQuery('products', current)) : wc.requestPage<Product>(withQuery('products', current));
		},
		placeholderData: (previous) => previous,
	});
}

/** Counters of the products screen (per status, out of stock, low stock). */
export function useProductsSummary() {
	const { fd } = useWooApi();

	return useQuery<ProductsSummary>({
		key: wooKeys.summary,
		query: ({ signal }) => fd<ProductsSummary>('GET', 'products/summary', undefined, { signal }),
	});
}

/** Every category, walked page by page so the filter and the forms show the whole tree. */
export function useCategories() {
	const { wc } = useWooApi();

	return useQuery<Category[]>({
		key: wooKeys.categories,
		query: () => fetchAll<Category>(wc, 'products/categories', { _fields: 'id,name,parent,count,slug,description,image' }),
		staleTime: 60_000,
	});
}

/**
 * A page of product tags.
 *
 * @param params Query parameters; the default is the hundred most used, for the list filter.
 */
export function useTags(params: MaybeRefOrGetter<Record<string, unknown>> = { per_page: 100, orderby: 'count', order: 'desc', _fields: 'id,name' }) {
	const { wc } = useWooApi();
	const current = () => cleanParams(toValue(params));

	return useQuery<ListPage<Tag>>({
		key: () => wooKeys.tags(current()),
		query: () => wc.requestPage<Tag>(withQuery('products/tags', current())),
		placeholderData: (previous) => previous,
	});
}

/** Product brands (WooCommerce 9.6+), the whole list: a store has tens of them, not thousands. */
export function useBrands() {
	const { wc } = useWooApi();

	return useQuery<Category[]>({
		key: wooKeys.brands,
		query: () => fetchAll<Category>(wc, 'products/brands', { _fields: 'id,name,parent,count,slug,description,image' }),
		staleTime: 60_000,
	});
}

/** Variations of a variable product, for the quick panel of the list. */
export function useVariations(productId: MaybeRefOrGetter<number>, enabled: MaybeRefOrGetter<boolean> = true) {
	const { wc } = useWooApi();

	return useQuery<Variation[]>({
		key: () => wooKeys.variations(toValue(productId)),
		enabled: () => toValue(enabled) && toValue(productId) > 0,
		query: ({ signal }) =>
			wc.request<Variation[]>(
				'GET',
				withQuery(`products/${toValue(productId)}/variations`, {
					per_page: 100,
					_fields: 'id,sku,price,regular_price,sale_price,stock_status,stock_quantity,manage_stock,attributes,image,status',
				}),
				undefined,
				{ signal },
			),
	});
}

/** Shipping classes as select options (by slug, which is what a product stores). */
export function useShippingClasses() {
	const { wc } = useWooApi();

	return useQuery<Option[]>({
		key: wooKeys.shippingClasses,
		query: async ({ signal }) => {
			const classes = await wc.request<{ name: string; slug: string }[]>('GET', withQuery('products/shipping_classes', { per_page: 100, _fields: 'id,name,slug' }), undefined, {
				signal,
			});

			return (classes ?? []).map((item) => ({ value: item.slug, label: item.name }));
		},
		staleTime: 300_000,
	});
}

/** The global attributes. */
export function useAttributes() {
	const { wc } = useWooApi();

	return useQuery<Attribute[]>({
		key: wooKeys.attributes,
		query: ({ signal }) => wc.request<Attribute[]>('GET', withQuery('products/attributes', { per_page: 100 }), undefined, { signal }),
	});
}

/** A page of coupons. */
export function useCoupons(params: MaybeRefOrGetter<Record<string, unknown>>) {
	const { wc } = useWooApi();
	const current = () => cleanParams(toValue(params));

	return useQuery<ListPage<Coupon>>({
		key: () => wooKeys.coupons(current()),
		query: () => wc.requestPage<Coupon>(withQuery('coupons', current())),
		placeholderData: (previous) => previous,
	});
}

/**
 * A mutation that invalidates the given keys once it succeeds, and shows the server's message when it
 * fails — the REST API writes its errors for people. Callers that `await mutateAsync()` still get the
 * rejection, to stop what came after it.
 *
 * @param mutation The request.
 * @param invalidate Keys to refresh afterwards (prefixes), or a function of the variables giving them —
 *                   for a screen whose route parameter changes while it stays mounted.
 */
export function useWooMutation<TData, TVars>(mutation: (vars: TVars) => Promise<TData>, invalidate: readonly EntryKey[] | (() => readonly EntryKey[]) = []) {
	const cache = useQueryCache();
	const toasts = useToasts();

	return useMutation<TData, TVars>({
		mutation,
		onSuccess: () => {
			refreshQueries(cache, ...(typeof invalidate === 'function' ? invalidate() : invalidate));
		},
		onError: (error) => {
			toasts.error(errorMessage(error));
		},
	});
}

/** Payload of the plugin's bulk routes. */
export interface BulkPayload {
	ids: number[];
	action: string;
	value?: unknown;
}

export function useProductsBulk() {
	const { fd } = useWooApi();

	return useWooMutation<BulkResult, BulkPayload>((payload) => fd<BulkResult>('POST', 'products/bulk', payload), [wooKeys.productsRoot, wooKeys.summary]);
}

export function useDuplicateProduct() {
	const { fd } = useWooApi();

	return useWooMutation<Product, number>((id) => fd<Product>('POST', `products/${id}/duplicate`), [wooKeys.productsRoot, wooKeys.summary]);
}

export function useUpdateProduct() {
	const { wc } = useWooApi();

	return useWooMutation<Product, { id: number; data: Record<string, unknown> }>(({ id, data }) => wc.request<Product>('PUT', `products/${id}`, data), [
		wooKeys.productsRoot,
		wooKeys.summary,
	]);
}

export function useUpdateVariation(productId: MaybeRefOrGetter<number>) {
	const { wc } = useWooApi();

	return useWooMutation<Variation, { id: number; data: Record<string, unknown> }>(
		({ id, data }) => wc.request<Variation>('PUT', `products/${toValue(productId)}/variations/${id}`, data),
		[wooKeys.summary],
	);
}

/* ------------------------------------------------------------------ Orders */

/** A page of orders. */
export function useOrders(params: MaybeRefOrGetter<Record<string, unknown>>) {
	const { wc } = useWooApi();
	const current = () => cleanParams(toValue(params));

	return useQuery<ListPage<Order>>({
		key: () => orderKeys.orders(current()),
		query: () => wc.requestPage<Order>(withQuery('orders', { ...current(), _fields: ORDER_FIELDS })),
		placeholderData: (previous) => previous,
	});
}

/**
 * The columns other plugins add to WooCommerce's orders list, with their cells for the given orders
 * (see `buildOrderColumnsUrl`). The key sits under the orders root, so whatever refreshes the orders
 * refreshes these too.
 *
 * @param ids The orders on screen; with none, nothing is asked.
 */
export function useOrderColumns(ids: MaybeRefOrGetter<number[]>) {
	const { wp } = useApi();
	const session = useSessionStore();

	return useQuery<OrderColumns>({
		key: () => [...orderKeys.ordersRoot, 'columns', toValue(ids).join(',')],
		enabled: () => toValue(ids).length > 0,
		query: async () => readOrderColumns(await wp.requestUrl<unknown>('GET', buildOrderColumnsUrl(session.urls.admin, session.rest.nonce, toValue(ids)))),
		placeholderData: (previous) => previous,
	});
}

/** Counters per status and the revenue of a period. */
export function useOrdersSummary(params: MaybeRefOrGetter<Record<string, unknown>> = {}) {
	const { fd } = useWooApi();
	const current = () => cleanParams(toValue(params));

	return useQuery<OrdersSummary>({
		key: () => orderKeys.summary(current()),
		query: ({ signal }) => fd<OrdersSummary>('GET', withQuery('orders/summary', current()), undefined, { signal }),
		placeholderData: (previous) => previous,
	});
}

export function useOrder(id: MaybeRefOrGetter<number>) {
	const { wc } = useWooApi();

	return useQuery<Order>({
		key: () => orderKeys.order(toValue(id)),
		enabled: () => toValue(id) > 0,
		query: ({ signal }) => wc.request<Order>('GET', `orders/${toValue(id)}`, undefined, { signal }),
	});
}

/** What `wc/v3` does not say about an order: images, refunded quantities, actions, the customer. */
export function useOrderContext(id: MaybeRefOrGetter<number>) {
	const { fd } = useWooApi();

	return useQuery<OrderContext>({
		key: () => orderKeys.context(toValue(id)),
		enabled: () => toValue(id) > 0,
		query: ({ signal }) => fd<OrderContext>('GET', `orders/${toValue(id)}/context`, undefined, { signal }),
	});
}

/**
 * The notes of an order, or of another order type `wc/v3` gives a notes route (`subscriptions`).
 *
 * @param id Order id.
 * @param resource The `wc/v3` collection the order is in.
 */
export function useOrderNotes(id: MaybeRefOrGetter<number>, resource: 'orders' | 'subscriptions' = 'orders') {
	const { wc } = useWooApi();

	return useQuery<OrderNote[]>({
		key: () => orderKeys.notes(toValue(id)),
		enabled: () => toValue(id) > 0,
		query: ({ signal }) => wc.request<OrderNote[]>('GET', withQuery(`${resource}/${toValue(id)}/notes`, { type: 'any' }), undefined, { signal }),
	});
}

/** The newer and the older order around one, for the arrows of the details header. */
export function useOrderSiblings(id: MaybeRefOrGetter<number>, dateCreatedGmt: MaybeRefOrGetter<string | undefined>) {
	const { wc } = useWooApi();

	return useQuery<{ previous: Order | null; next: Order | null }>({
		key: () => [...orderKeys.siblings(toValue(id)), toValue(dateCreatedGmt) ?? ''],
		enabled: () => toValue(id) > 0 && Boolean(toValue(dateCreatedGmt)),
		query: async ({ signal }) => {
			const base = { per_page: 1, orderby: 'date', status: 'any', exclude: String(toValue(id)), dates_are_gmt: 'true', _fields: 'id,number' };
			const date = toValue(dateCreatedGmt);

			const [newer, older] = await Promise.all([
				wc.request<Order[]>('GET', withQuery('orders', { ...base, after: date, order: 'asc' }), undefined, { signal }),
				wc.request<Order[]>('GET', withQuery('orders', { ...base, before: date, order: 'desc' }), undefined, { signal }),
			]);

			return { previous: newer?.[0] ?? null, next: older?.[0] ?? null };
		},
	});
}

/** Countries and their states, sorted by name; they never change during a visit. */
export function useCountries() {
	const { wc } = useWooApi();

	return useQuery<Country[]>({
		key: orderKeys.countries,
		staleTime: Infinity,
		query: async ({ signal }) => {
			const countries = await wc.request<Country[]>('GET', withQuery('data/countries', { _fields: 'code,name,states' }), undefined, { signal });

			return [...(countries ?? [])].sort((a, b) => a.name.localeCompare(b.name));
		},
	});
}

export function useOrdersBulk() {
	const { fd } = useWooApi();

	return useWooMutation<BulkResult, BulkPayload>((payload) => fd<BulkResult>('POST', 'orders/bulk', payload), [orderKeys.ordersRoot, orderKeys.summaryRoot]);
}

export function useUpdateOrder() {
	const { wc } = useWooApi();
	const cache = useQueryCache();
	const toasts = useToasts();

	return useMutation<Order, { id: number; data: Record<string, unknown> }>({
		mutation: ({ id, data }) => wc.request<Order>('PUT', `orders/${id}`, data),
		onSuccess: (_order, { id }) => {
			refreshQueries(cache, orderKeys.ordersRoot, orderKeys.summaryRoot, orderKeys.order(id), orderKeys.context(id), orderKeys.notes(id));
		},
		onError: (error) => {
			toasts.error(errorMessage(error));
		},
	});
}

/** Run one of the order actions WooCommerce and extensions register (resend email, regenerate…). */
export function useOrderAction(id: MaybeRefOrGetter<number>) {
	const { fd } = useWooApi();

	return useWooMutation<{ success: boolean }, string>(
		(action) => fd<{ success: boolean }>('POST', `orders/${toValue(id)}/action`, { action }),
		() => [orderKeys.order(toValue(id)), orderKeys.context(toValue(id)), orderKeys.notes(toValue(id))],
	);
}
