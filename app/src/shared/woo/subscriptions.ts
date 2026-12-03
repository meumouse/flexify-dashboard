import type { Order } from './types';

/**
 * Rules of the subscription screens that need no framework: what a row of the list carries, the
 * tone of each status, what each action is called and how a subscription's items read in one line.
 */

/** A subscription status, as the REST API speaks it (no `wc-` prefix). */
export type SubscriptionStatus = 'pending' | 'active' | 'on-hold' | 'pending-cancel' | 'cancelled' | 'expired' | 'switched' | 'trash';

/**
 * What the list can do to a subscription (`WooCommerceSubscriptions::ACTIONS`). `cancel` is the
 * plugin's "Cancel": an active subscription keeps running until the end of what was paid for;
 * `cancel-now` ends it at once.
 */
export type SubscriptionAction = 'active' | 'on-hold' | 'cancel' | 'cancel-now' | 'trash' | 'untrash' | 'delete';

/** A row of `flexify-dashboard/v1/woocommerce/subscriptions`. */
export interface SubscriptionRow {
	id: number;
	number: string;
	status: SubscriptionStatus | string;
	customer: { id: number; name: string; email: string };
	items: { name: string; quantity: number; product_id: number }[];
	total: string;
	currency: string;
	/** The plugin's own sentence for the price and the period: "R$ 49,90 / month". */
	recurring: string;
	billing_period: string;
	billing_interval: number;
	/** ISO 8601 in UTC; empty when the subscription has no such date. */
	dates: Record<'start' | 'trial_end' | 'next_payment' | 'last_payment' | 'end', string>;
	/** Active, and the next payment is in the past: the renewal did not run. */
	overdue: boolean;
	orders: number;
	payment_method: string;
	payment_method_title: string;
	manual: boolean;
	/** The actions the plugin allows for this subscription now, in the order its list shows them. */
	actions: SubscriptionAction[];
}

/** Subscriptions per status (`any` is every one not in the bin). */
export type SubscriptionsSummary = Partial<Record<SubscriptionStatus | 'any', number>>;

/** What `subscriptions/bulk` answers. */
export interface SubscriptionsBulkResult {
	updated: number[];
	failed: { id: number; message: string }[];
}

/**
 * The badge tone of a status: green while it renews, amber while it waits on someone, red once it
 * stopped for good, grey for the rest.
 */
export function subscriptionStatusTone(status: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
	switch (status) {
		case 'active':
			return 'success';
		case 'on-hold':
		case 'pending-cancel':
		case 'pending':
			return 'warning';
		case 'cancelled':
			return 'danger';
		case 'switched':
			return 'info';
		default:
			return 'neutral';
	}
}

/**
 * The items of a subscription in one line: the first two names, then how many more.
 *
 * @param items The row's items.
 * @param more Text for the rest, with `%d` for how many (translated by the caller).
 */
export function itemsSummary(items: SubscriptionRow['items'], more: string): string {
	const names = items.slice(0, 2).map((item) => (item.quantity > 1 ? `${item.name} × ${item.quantity}` : item.name));
	const rest = items.length - names.length;

	return rest > 0 ? `${names.join(', ')} ${more.replace('%d', String(rest))}` : names.join(', ');
}

/** Actions that cannot be taken back with one click, which the screen confirms first. */
export function isDestructiveAction(action: SubscriptionAction): boolean {
	return action === 'cancel' || action === 'cancel-now' || action === 'delete';
}

/** How an order relates to a subscription. */
export type SubscriptionRelation = 'parent' | 'renewal' | 'switch' | 'resubscribe';

/** An order of a subscription, as `subscriptions/{id}/context` lists them. */
export interface RelatedOrder {
	id: number;
	number: string;
	relation: SubscriptionRelation | string;
	status: string;
	status_label: string;
	total: string;
	currency: string;
	date: string;
}

/** What `flexify-dashboard/v1/woocommerce/subscriptions/{id}/context` answers. */
export interface SubscriptionContext {
	row: SubscriptionRow;
	/** The "Actions" menu of the plugin's edit screen: its own and those of extensions. */
	order_actions: { value: string; label: string }[];
	related_orders: RelatedOrder[];
	/** Which dates the plugin lets change now (the gateway, the status and the payments decide). */
	editable_dates: Record<'start' | 'trial_end' | 'next_payment' | 'end', boolean>;
	payment: {
		count: number;
		failed: number;
		suspensions: number;
		supports: string[];
		change_url: string;
		retries: { id: number; order_id: number; status: string; date: string }[];
	};
	recipient: { id: number; name: string; email: string } | null;
	customer: { avatar: string; profile_url: string };
	classic_url: string;
}

/** What running an action of the "Actions" menu answers. */
export interface SubscriptionActionResult {
	messages: { type: 'success' | 'error'; text: string }[];
	/** Orders the action created: a renewal, a parent order. */
	orders: number[];
	status: string;
}

/**
 * Actions that take money or reach the customer, which the screen confirms first. "Process renewal"
 * charges the payment method on file when the gateway renews automatically.
 */
export function actionNeedsConfirmation(action: string): boolean {
	return action === 'wcs_process_renewal' || action.startsWith('wcs_customer_notification');
}

/** A subscription as `wc/v3/subscriptions/{id}` answers it: an order with a schedule. */
export type Subscription = Order & {
	parent_id: number;
	billing_period: string;
	billing_interval: number | string;
	requires_manual_renewal?: boolean;
	/** Dates in UTC (`2026-12-08T19:15:33`), empty when the subscription has none. */
	start_date_gmt?: string;
	trial_end_date_gmt?: string;
	next_payment_date_gmt?: string;
	last_payment_date_gmt?: string;
	cancelled_date_gmt?: string;
	end_date_gmt?: string;
};
