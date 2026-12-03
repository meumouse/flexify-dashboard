import { defineStore } from 'pinia';
import { bootData } from '@/core/boot';
import { __ } from '@/core/i18n';
import type { BadgeTone } from '@/ui/Badge.vue';
import { DEFAULT_CURRENCY, formatPrice, localizeDecimal, parsePrice } from '@/shared/woo/price';
import type { Currency, Option, OrderStatusOption, StoreCapability, StoreData, StoreFeature } from '@/shared/woo/types';

/** The script tag the WooCommerce screens print, carrying the store data in `woocommerce-data`. */
export const WOO_SCRIPT = '#fd-woocommerce-script';

const DEFAULTS: StoreData = {
	active: false,
	hpos: false,
	currency: DEFAULT_CURRENCY,
	weight_unit: 'kg',
	dimension_unit: 'cm',
	manage_stock: true,
	low_stock_amount: 2,
	product_editor: false,
	product_editor_extensions: [],
	tax_classes: [],
	taxes_enabled: false,
	coupons_enabled: true,
	product_types: [],
	stock_statuses: [],
	order_statuses: [],
	payment_gateways: [],
	shipping_methods: [],
	capabilities: {},
	urls: {},
};

/**
 * Badge tone of a status color as the PHP names them (`WooCommerce::get_order_statuses()` speaks the
 * palette of the 2.0.0 badges): the kit has five tones, so the decorative ones fold into neutral.
 *
 * @param color `success`, `warning`, `error`, `primary`, `info`, `light`, `dark`…
 */
export function toneOf(color: string | undefined): BadgeTone {
	switch (color) {
		case 'success':
			return 'success';
		case 'warning':
			return 'warning';
		case 'error':
		case 'danger':
			return 'danger';
		case 'primary':
		case 'info':
			return 'info';
		default:
			return 'neutral';
	}
}

/** Stock statuses WooCommerce always has, for a payload that did not list them. */
export const defaultStockStatuses = (): Option[] => [
	{ value: 'instock', label: __('In stock') },
	{ value: 'outofstock', label: __('Out of stock') },
	{ value: 'onbackorder', label: __('On backorder') },
];

/**
 * The store as the page was rendered: currency, statuses, units, capabilities and the classic URLs,
 * read from `#fd-woocommerce-script` without a request, plus the money helpers bound to it.
 *
 * Every WooCommerce screen names `WOO_SCRIPT` as its tag when it mounts (see `screens/`), and the
 * store names it again here, so it reads the store's payload whoever asked for the boot data first.
 */
export const useWooStore = defineStore('woocommerce', () => {
	const data: StoreData = { ...DEFAULTS, ...((bootData(WOO_SCRIPT).page.woocommerce as Partial<StoreData> | undefined) ?? {}) };
	const currency: Currency = { ...DEFAULT_CURRENCY, ...data.currency };
	const statuses = new Map(data.order_statuses.map((status) => [status.value, status]));
	const stockStatuses = data.stock_statuses.length ? data.stock_statuses : defaultStockStatuses();

	/** A sum in the store currency: `R$ 1.234,50`. Empty for an empty value. */
	function price(value: string | number | null | undefined): string {
		return formatPrice(value, currency);
	}

	/** What the user typed (`1.234,50`) as the decimal string `wc/v3` takes (`1234.50`). */
	function toDecimal(value: string | number | null | undefined): string {
		return parsePrice(value, currency);
	}

	/** An API decimal (`59.90`) as a form field shows it in this store (`59,90`). */
	function localize(value: string | number | null | undefined): string {
		return localizeDecimal(value, currency);
	}

	/** Label and color of an order status; an unknown slug (a removed extension's) is shown as is. */
	function orderStatus(slug: string): OrderStatusOption {
		return statuses.get(slug) ?? { value: slug, label: slug, color: 'light' };
	}

	/**
	 * Whether the user may do something in the store. An absent capability means the payload was not
	 * printed (a filtered `get_js_data()`), so it is allowed and the server has the last word.
	 */
	function can(capability: StoreCapability): boolean {
		return data.capabilities[capability] !== false;
	}

	/** Whether a WooCommerce feature is on. An absent one is off: the screen hides what needs it. */
	function has(feature: StoreFeature): boolean {
		return data.features?.[feature] === true;
	}

	return { data, currency, stockStatuses, price, toDecimal, localize, orderStatus, can, has };
});
