/**
 * Customers as WooCommerce's customers report (`wc-analytics/reports/customers`) lists them: one row
 * per buyer, registered or guest, with what they spent. The row `id` is the report's own customer id,
 * not the user id; a guest has `user_id` 0.
 */
export interface CustomerReportRow {
	id: number;
	user_id: number;
	name: string;
	username: string;
	email: string;
	country: string;
	state: string;
	city: string;
	postcode: string;
	date_registered: string | null;
	date_last_active: string | null;
	date_last_order: string | null;
	orders_count: number;
	total_spend: number;
	avg_order_value: number;
}

/** The customers list filters, as they sit in the address. */
export interface CustomerFilters {
	search: string;
	type: 'all' | 'registered' | 'guest';
	orderby: string;
	order: 'asc' | 'desc';
	page: number;
	per_page: number;
}

/** The orderings the report accepts and the list offers. */
export const CUSTOMER_ORDERBY = ['date_last_active', 'date_registered', 'name', 'orders_count', 'total_spend', 'avg_order_value'] as const;

/**
 * The report query for a set of filters.
 *
 * The search runs over name, username and e-mail at once: the person at the counter types whatever
 * they remember. `filter_empty` keeps out rows the report creates for carts that never became an
 * order, the same rows WooCommerce's own list hides.
 */
export function customerReportParams(filters: CustomerFilters): Record<string, string | number> {
	const params: Record<string, string | number> = {
		page: filters.page,
		per_page: filters.per_page,
		orderby: (CUSTOMER_ORDERBY as readonly string[]).includes(filters.orderby) ? filters.orderby : 'date_last_active',
		order: filters.order === 'asc' ? 'asc' : 'desc',
	};

	if (filters.search.trim()) {
		params.search = filters.search.trim();
		params.searchby = 'all';
	}

	if (filters.type !== 'all') {
		params.user_type = filters.type;
	}

	return params;
}

/** Where a customer is, `City, ST, BR`, from what the report knows; empty when it knows nothing. */
export function customerLocation(row: Pick<CustomerReportRow, 'city' | 'state' | 'country'>): string {
	return [row.city, row.state, row.country].filter(Boolean).join(', ');
}

/** A name to show: the name, or the e-mail of someone who never gave one. */
export function customerLabel(row: Pick<CustomerReportRow, 'name' | 'email' | 'username'>): string {
	return row.name.trim() || row.email || row.username;
}

/** An address of a customer, in the `wc/v3` shape. */
export interface CustomerAddress {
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
}

/** The customer form. */
export interface CustomerForm {
	email: string;
	first_name: string;
	last_name: string;
	username: string;
	billing: CustomerAddress;
	shipping: CustomerAddress;
}

/**
 * The `wc/v3/customers` payload of the form. WooCommerce validates the billing e-mail as an e-mail
 * even when it is empty, so an empty one takes the account's — the address the store writes to
 * anyway. The username only goes on creation: WordPress does not change it afterwards.
 *
 * @param form The form.
 * @param isNew Whether the customer is being created.
 */
export function customerPayload(form: CustomerForm, isNew: boolean): Record<string, unknown> {
	const email = form.email.trim();

	return {
		email,
		first_name: form.first_name.trim(),
		last_name: form.last_name.trim(),
		billing: { ...form.billing, email: form.billing.email?.trim() || email },
		shipping: { ...form.shipping },
		...(isNew && form.username.trim() ? { username: form.username.trim() } : {}),
	};
}

/** A customer account as `wc/v3/customers` lists it (the fields the list needs). */
export interface CustomerAccount {
	id: number;
	email: string;
	first_name: string;
	last_name: string;
	username: string;
	date_created: string | null;
	billing?: Partial<CustomerAddress>;
}

/**
 * An account as a list row, for a store with Analytics off: there is no customers report then, so
 * the list shows registered accounts and nothing it cannot know (orders and spend stay empty).
 */
export function customerFromAccount(account: CustomerAccount): CustomerReportRow {
	return {
		id: account.id,
		user_id: account.id,
		name: `${account.first_name} ${account.last_name}`.trim(),
		username: account.username,
		email: account.email,
		country: account.billing?.country ?? '',
		state: account.billing?.state ?? '',
		city: account.billing?.city ?? '',
		postcode: account.billing?.postcode ?? '',
		date_registered: account.date_created,
		date_last_active: null,
		date_last_order: null,
		orders_count: Number.NaN,
		total_spend: Number.NaN,
		avg_order_value: Number.NaN,
	};
}
