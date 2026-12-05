import type { Option } from './types';

/**
 * Filters other plugins add to the orders list, described as data.
 *
 * On the native list an extension prints a `<select>` above the table and reads its value from the
 * request. The orders screen draws no markup of others, so the extension describes the filter
 * instead: PHP adds it to `order_filters` in the store data (the `flexify-dashboard/woocommerce/js-data`
 * filter), the list draws a `Select` for it, and the chosen value travels to `wc/v3/orders` in the
 * parameter the extension named, where its own `woocommerce_rest_orders_prepare_object_query`
 * callback narrows the query.
 */

/** One filter an extension described. */
export type OrderFilter = {
	/** Unique id, the extension's own. */
	id: string;
	/** Query parameter of `wc/v3/orders` that takes the chosen value. */
	param: string;
	/** Label of the field. */
	label: string;
	/** What the field says with nothing chosen. */
	placeholder?: string;
	options: Option[];
};

/** A filter in use, as the list's chips show it. */
export type ActiveOrderFilter = { key: string; label: string };

/**
 * Key of an extension's filter among the list's filters, and so in the address. Prefixed, so an
 * extension that calls its filter `status` or `page` cannot take one of the list's own.
 *
 * @param id Id of the filter.
 */
export const orderFilterKey = (id: string): string => `x_${id}`;

/**
 * The filters an extension described, without the ones that could not be drawn: no id, no
 * parameter, no option, or an id already taken.
 *
 * @param raw `order_filters` as the page printed it.
 */
export function cleanOrderFilters(raw: unknown): OrderFilter[] {
	const seen = new Set<string>();
	const filters: OrderFilter[] = [];

	for (const entry of Array.isArray(raw) ? raw : []) {
		const filter = (entry ?? {}) as Partial<OrderFilter>;
		const id = String(filter.id ?? '');
		const param = String(filter.param ?? '');
		const options = (Array.isArray(filter.options) ? filter.options : [])
			.map((option) => ({ value: String(option?.value ?? ''), label: String(option?.label ?? option?.value ?? '') }))
			.filter((option) => option.value !== '');

		if (!/^[a-z0-9_-]+$/i.test(id) || !/^[a-z0-9_-]+$/i.test(param) || !options.length || seen.has(id)) {
			continue;
		}

		seen.add(id);
		filters.push({ id, param, label: String(filter.label ?? id), placeholder: filter.placeholder ? String(filter.placeholder) : undefined, options });
	}

	return filters;
}

/**
 * The default (empty) value of every extension filter, to add to the list's own defaults.
 *
 * @param filters Filters of the extensions.
 */
export const orderFilterDefaults = (filters: OrderFilter[]): Record<string, string> => Object.fromEntries(filters.map((filter) => [orderFilterKey(filter.id), '']));

/**
 * The query parameters for the values chosen: each under the parameter its extension named.
 *
 * @param filters Filters of the extensions.
 * @param values The list's filters, as read from the address.
 */
export function orderFilterParams(filters: OrderFilter[], values: Record<string, string | number>): Record<string, string> {
	const params: Record<string, string> = {};

	for (const filter of filters) {
		const value = String(values[orderFilterKey(filter.id)] ?? '');

		// A value typed into the address that is not one of the options is not sent on.
		if (filter.options.some((option) => option.value === value)) {
			params[filter.param] = value;
		}
	}

	return params;
}

/**
 * The extension filters in use, for the chips above the list.
 *
 * @param filters Filters of the extensions.
 * @param values The list's filters, as read from the address.
 */
export function activeOrderFilters(filters: OrderFilter[], values: Record<string, string | number>): ActiveOrderFilter[] {
	const active: ActiveOrderFilter[] = [];

	for (const filter of filters) {
		const option = filter.options.find((entry) => entry.value === String(values[orderFilterKey(filter.id)] ?? ''));

		if (option) {
			active.push({ key: orderFilterKey(filter.id), label: `${filter.label}: ${option.label}` });
		}
	}

	return active;
}
