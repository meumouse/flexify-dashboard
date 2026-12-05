import type { OrderPanel } from './orderPanels';
import type { ProductDataPanel } from './productPanels';

/**
 * Shapes of the WooCommerce payloads used by the WooCommerce screens.
 *
 * Only the fields the plugin actually reads are typed; the REST responses carry more.
 */

export type Option = {
	value: string;
	label: string;
};

export type OrderStatusOption = Option & {
	color?: string;
};

export type Currency = {
	code: string;
	symbol: string;
	position: 'left' | 'right' | 'left_space' | 'right_space';
	thousand_separator: string;
	decimal_separator: string;
	decimals: number;
};

export type StoreCapability =
	| 'edit_products'
	| 'delete_products'
	| 'edit_shop_orders'
	| 'delete_shop_orders'
	| 'manage_woocommerce'
	| 'view_woocommerce_reports'
	| 'manage_product_terms'
	| 'edit_users'
	| 'create_users';

/** WooCommerce features a screen adapts to (`WooCommerce::WATCHED_FEATURES`). */
export type StoreFeature =
	| 'analytics'
	| 'cost_of_goods_sold'
	| 'fulfillments'
	| 'order_attribution'
	| 'order_withdrawal'
	| 'point_of_sale'
	| 'block_email_editor'
	| 'rest-api-v4'
	| 'custom_order_tables';

/** The WooCommerce screens the panel replaces (`WooCommerce::PAGE_OPTIONS`). */
export type StorePage = 'products' | 'orders' | 'settings' | 'customers' | 'analytics' | 'status' | 'home' | 'subscriptions';

export type StoreUrls = Partial<
	Record<
		| 'products'
		| 'classic_products'
		| 'new_product'
		| 'product_import'
		| 'classic_product_import'
		| 'product_export'
		| 'product_categories'
		| 'classic_product_categories'
		| 'product_brands'
		| 'classic_product_brands'
		| 'product_reviews'
		| 'classic_product_reviews'
		| 'product_tags'
		| 'classic_product_tags'
		| 'orders'
		| 'classic_orders'
		| 'new_order'
		| 'settings'
		| 'users'
		| 'coupons'
		| 'classic_coupons'
		| 'product_attributes'
		| 'customers'
		| 'classic_customers'
		| 'analytics'
		| 'classic_analytics'
		| 'status'
		| 'classic_status'
		| 'classic_settings'
		| 'home'
		| 'classic_home'
		| 'user_edit'
		| 'subscriptions'
		| 'classic_subscriptions',
		string
	>
>;

export type StoreData = {
	active: boolean;
	version?: string;
	hpos: boolean;
	/** Which watched features are on; an absent one is off. */
	features?: Partial<Record<StoreFeature, boolean>>;
	/** Which replaced screens are on, to link to the screen or to WooCommerce's. */
	pages?: Partial<Record<StorePage, boolean>>;
	/** What the product import and export need: admin-ajax and the nonces of WooCommerce's actions. */
	transfer?: { ajax_url: string; export: string; import: string; prepare: string };
	currency: Currency;
	weight_unit: string;
	dimension_unit: string;
	manage_stock: boolean;
	low_stock_amount: number;
	product_editor: boolean;
	product_editor_extensions: { id: string; label: string; type: string }[];
	/** Product data tabs of extensions that describe their panel, drawn by the editor. */
	product_data_panels?: ProductDataPanel[];
	tax_classes: Option[];
	taxes_enabled: boolean;
	coupons_enabled: boolean;
	product_types: Option[];
	stock_statuses: Option[];
	order_statuses: OrderStatusOption[];
	payment_gateways: Option[];
	shipping_methods: Option[];
	capabilities: Partial<Record<StoreCapability, boolean>>;
	/** The shop itself, for what goes out with its name on it: a printed order */
	store?: { name: string; address: string[]; email: string };
	/** WooCommerce Subscriptions, when it is active (`Integrations\WooCommerce\Subscriptions`). */
	subscriptions?: SubscriptionsData;
	/** Filters extensions add to the orders list, as PHP printed them; read through `cleanOrderFilters`. */
	order_filters?: unknown;
	urls: StoreUrls;
};

/** What the subscription screens read when they start. */
export type SubscriptionsData = {
	version: string;
	/** Statuses without the `wc-` prefix, as the REST API speaks them. */
	statuses: Option[];
	/** Billing periods: `day`, `week`, `month`, `year`. */
	periods: Option[];
	intervals: { value: number; label: string }[];
	modules: Partial<Record<SubscriptionsModule, boolean>>;
	/** On a copy of the live store the plugin makes every subscription manual and stops its emails. */
	site: { duplicate: boolean; live_url: string; actions?: Partial<Record<'ignore' | 'update', string>> };
	/** Enabled gateway id → the subscription features it supports. */
	gateways: Record<string, string[]>;
	urls: Partial<Record<'settings' | 'reports', string>>;
	/** The plugin's coupon types: sign-up fee and recurring discounts. */
	coupon_types?: Option[];
};

export type SubscriptionsModule =
	| 'retry'
	| 'gifting'
	| 'switching'
	| 'early_renewal'
	| 'manual_renewals'
	| 'simple_subscription'
	| 'variable_subscription'
	| 'downloads';

/** A custom field of a product or order, as `wc/v3` lists them. */
export interface MetaData {
	id?: number;
	key: string;
	value: unknown;
}

export type TermRef = {
	id: number;
	name: string;
	slug?: string;
};

export type ProductImage = {
	id?: number;
	src: string;
	alt?: string;
	name?: string;
};

export type ProductStatus = 'publish' | 'draft' | 'pending' | 'private' | 'future' | 'trash';

export type ProductDimensions = {
	length: string;
	width: string;
	height: string;
};

export type Product = {
	id: number;
	name: string;
	slug: string;
	permalink?: string;
	date_created?: string;
	date_modified?: string;
	type: string;
	status: ProductStatus;
	featured: boolean;
	catalog_visibility: string;
	sku: string;
	price: string;
	regular_price: string;
	sale_price: string;
	price_html?: string;
	on_sale?: boolean;
	stock_quantity: number | null;
	stock_status: string;
	manage_stock: boolean;
	backorders: string;
	categories?: TermRef[];
	tags?: TermRef[];
	images?: ProductImage[];
	variations?: number[];
	total_sales?: number;
	weight?: string;
	dimensions?: ProductDimensions;
	shipping_class?: string;
	date_on_sale_from?: string | null;
	date_on_sale_to?: string | null;

	/* Fields only the editor reads */
	description?: string;
	short_description?: string;
	tax_status?: string;
	tax_class?: string;
	low_stock_amount?: number | null;
	/** GTIN, UPC, EAN or ISBN. */
	global_unique_id?: string;
	brands?: TermRef[];
	/** Cost of goods, when the feature is on. */
	cost_of_goods_sold?: { values?: { defined_value: number | null; effective_value?: number }[]; total_value?: number };
	/** Values of the extension panels (`product_data_panels`), by panel and field; null without any. */
	flexify_product_data?: Record<string, Record<string, unknown>> | null;
	meta_data?: MetaData[];
	sold_individually?: boolean;
	virtual?: boolean;
	downloadable?: boolean;
	external_url?: string;
	button_text?: string;
	attributes?: ProductAttributeValue[];
	purchase_note?: string;
	menu_order?: number;
	reviews_allowed?: boolean;
	upsell_ids?: number[];
	cross_sell_ids?: number[];
	grouped_products?: number[];
	downloads?: DownloadableFile[];
	download_limit?: number;
	download_expiry?: number;
};

export type DownloadableFile = {
	id: string;
	name: string;
	file: string;
};

export type ProductAttributeValue = {
	id: number;
	name: string;
	position: number;
	visible: boolean;
	variation: boolean;
	options: string[];
};

export type VariationAttribute = {
	id?: number;
	name: string;
	option: string;
};

export type Variation = {
	id: number;
	sku: string;
	price: string;
	regular_price: string;
	sale_price: string;
	stock_status: string;
	stock_quantity: number | null;
	manage_stock: boolean;
	attributes: VariationAttribute[];
	image?: ProductImage | null;
	status?: string;
};

export type ProductsSummary = {
	total: number;
	publish: number;
	draft: number;
	pending: number;
	private: number;
	trash: number;
	outofstock: number;
	lowstock: number;
};

export type Category = {
	id: number;
	name: string;
	slug: string;
	parent: number;
	description?: string;
	display?: string;
	count: number;
	image?: ProductImage | null;
};

export type Tag = {
	id: number;
	name: string;
	slug: string;
	description?: string;
	count: number;
};

export type AttributeTerm = {
	id: number;
	name: string;
	slug: string;
	description?: string;
	menu_order?: number;
	count?: number;
};

export type Attribute = {
	id: number;
	name: string;
	slug: string;
	type: string;
	order_by: string;
	has_archives: boolean;
};

/** WooCommerce's types, and WooCommerce Subscriptions' when it is active. */
export type CouponType = 'percent' | 'fixed_cart' | 'fixed_product' | 'sign_up_fee' | 'sign_up_fee_percent' | 'recurring_fee' | 'recurring_percent';

export type Coupon = {
	id: number;
	code: string;
	amount: string;
	discount_type: CouponType;
	description?: string;
	date_expires?: string | null;
	usage_count?: number;
	individual_use?: boolean;
	usage_limit?: number | null;
	usage_limit_per_user?: number | null;
	limit_usage_to_x_items?: number | null;
	free_shipping?: boolean;
	exclude_sale_items?: boolean;
	minimum_amount?: string;
	maximum_amount?: string;
	product_ids?: number[];
	excluded_product_ids?: number[];
	product_categories?: number[];
	excluded_product_categories?: number[];
	email_restrictions?: string[];
	status?: string;
	meta_data?: MetaData[];
};

export type BulkResult = {
	updated: number[];
	failed: { id: number; message: string }[];
};

export type BulkPriceValue = {
	target: 'regular' | 'sale';
	operation: 'increase' | 'decrease' | 'set';
	mode: 'percent' | 'fixed';
	amount: string;
};

export type Address = {
	first_name: string;
	last_name: string;
	company: string;
	address_1: string;
	address_2: string;
	city: string;
	state: string;
	postcode: string;
	country: string;
	email?: string;
	phone: string;
};

export type OrderTax = {
	id: number;
	total: string;
	subtotal?: string;
};

export type OrderLineItem = {
	id: number;
	name: string;
	product_id: number;
	variation_id?: number;
	quantity: number;
	sku: string;
	price: number | string;
	subtotal: string;
	subtotal_tax?: string;
	total: string;
	total_tax?: string;
	taxes?: OrderTax[];
	image?: ProductImage | null;
	meta_data?: { id: number; key: string; value: unknown; display_key?: string; display_value?: string }[];
};

export type OrderShippingLine = {
	id: number;
	method_title: string;
	method_id?: string;
	instance_id?: string;
	total: string;
	total_tax?: string;
};

export type OrderFeeLine = {
	id: number;
	name: string;
	total: string;
	total_tax?: string;
	tax_class?: string;
	tax_status?: string;
};

export type OrderCouponLine = {
	id: number;
	code: string;
	discount?: string;
	discount_tax?: string;
};

export type OrderRefundRef = {
	id: number;
	reason: string;
	total: string;
};

export type Order = {
	id: number;
	number: string;
	status: string;
	currency: string;
	currency_symbol?: string;
	date_created: string;
	date_created_gmt?: string;
	date_modified?: string;
	date_paid?: string | null;
	total: string;
	total_tax?: string;
	shipping_total?: string;
	discount_total?: string;
	customer_id: number;
	customer_note?: string;
	billing: Address;
	shipping: Address;
	payment_method?: string;
	payment_method_title?: string;
	transaction_id?: string;
	line_items: OrderLineItem[];
	shipping_lines?: OrderShippingLine[];
	fee_lines?: OrderFeeLine[];
	coupon_lines?: OrderCouponLine[];
	refunds?: OrderRefundRef[];
	created_via?: string;
	/** WooCommerce Subscriptions: `parent`, `renewal`, `switch`, `resubscribe`, or empty. */
	flexify_subscription_relation?: string;
};

export type OrderNote = {
	id: number;
	author: string;
	date_created: string;
	note: string;
	customer_note: boolean;
	added_by_user?: boolean;
};

export type OrdersSummary = {
	total: number;
	counts: Record<string, number>;
	period?: {
		net_revenue?: number;
		orders_count?: number;
	};
};

export type OrderContextItem = {
	image: string;
	sku: string;
	edit_url: string;
	meta: { key: string; value: string }[];
	refunded_qty: number;
	refunded_total: number;
};

export type OrderAction = {
	value: string;
	label: string;
};

export type OrderContext = {
	id: number;
	native_edit_url: string;
	customer: {
		id: number;
		avatar: string;
		profile_url: string;
		ip_address: string;
		user_agent: string;
	};
	payment: {
		title: string;
		transaction_id: string;
		transaction_url: string;
		supports_refunds: boolean;
		date_paid: string | null;
	};
	/** WooCommerce's "Customer history" box; null where it shows none (Analytics off). */
	customer_history: { orders_count: number; total_spend: number; avg_order_value: number; description: string } | null;
	/** WooCommerce's "Order attribution" box; null with the feature off. */
	attribution: {
		/** The origin label WooCommerce shows ("Source: Google", "Direct"). */
		origin: string;
		source_type: string;
		/** Translated device name, and its raw type for the icon. */
		device: string;
		device_type: string;
		session_pages: number | null;
		/** The fields behind "Show details": source type and UTM parameters. */
		details: { label: string; value: string }[];
	} | null;
	created_via?: string;
	actions: OrderAction[];
	items: Record<number, OrderContextItem>;
	custom_fields?: { key: string; value: string }[];
	/** Additional fields of the block checkout the customer filled in. */
	checkout_fields?: { label: string; value: string; group: 'contact' | 'order' | 'billing' | 'shipping' }[];
	/** Cost of goods and margin, with the feature on. */
	cogs?: { cost: number; margin: number } | null;
	/** Boxes extensions describe for the order (`flexify-dashboard/woocommerce/order-panels`). */
	panels: OrderPanel[];
};

export type Country = {
	code: string;
	name: string;
	states?: { code: string; name: string }[];
};

/** Sidebar card registered by an extension through the JavaScript hooks. */
export type ExtensionCard = {
	title?: string;
	component: unknown;
	metadata?: {
		id?: string;
		className?: string;
		framework?: 'vue' | 'react' | 'html';
		language?: 'vue' | 'react' | 'html';
		requires_capabilities?: string[];
		requiresCapabilities?: string[];
		requires_plugins?: string[];
		requiresPlugins?: string[];
	};
};

/** A product review as `wc/v3/products/reviews` lists it. */
export interface ProductReview {
	id: number;
	date_created: string;
	product_id: number;
	product_name: string;
	product_permalink: string;
	status: 'approved' | 'hold' | 'spam' | 'unspam' | 'trash' | 'untrash';
	reviewer: string;
	reviewer_email: string;
	/** HTML. */
	review: string;
	rating: number;
	verified: boolean;
	reviewer_avatar_urls?: Record<string, string>;
}

/** A row of the Analytics stock report (`wc-analytics/reports/stock`). */
export interface StockRow {
	id: number;
	parent_id: number;
	name: string;
	sku: string;
	stock_status: string;
	stock_quantity: number | null;
	manage_stock: boolean;
	low_stock_amount?: number | null;
}
