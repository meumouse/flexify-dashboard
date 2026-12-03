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
	/** Methods an admin can move the subscription to, with the fields each gateway keeps for it. */
	payment_methods: { id: string; title: string; fields: { table: string; key: string; label: string; value: string; disabled: boolean }[] }[];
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

/** The dates of a subscription a person sets. */
export type ScheduleDate = 'start' | 'trial_end' | 'next_payment' | 'end';

const pad = (value: number) => String(value).padStart(2, '0');

/**
 * A UTC date of the API (`2026-12-08T19:15:33Z`) as a `datetime-local` field shows it, in the
 * browser's time zone (`2026-12-08T16:15`). Empty stays empty.
 */
export function toLocalInput(iso: string): string {
	if (!iso) {
		return '';
	}

	const date = new Date(iso);

	if (Number.isNaN(date.getTime())) {
		return '';
	}

	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * What a `datetime-local` field holds (the browser's time zone) as the plugin stores dates: UTC in
 * `Y-m-d H:i:s`. The API's own ISO format, with the `T`, is refused by `update_dates()`.
 */
export function toSubscriptionDate(local: string): string {
	if (!local) {
		return '';
	}

	const date = new Date(local);

	if (Number.isNaN(date.getTime())) {
		return '';
	}

	return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:00`;
}

/**
 * What is wrong with a schedule, by date, before it goes to the server — the rules of the plugin's
 * `update_dates()` and of its edit screen, which wants every date but the start an hour ahead. The
 * server checks again; this is for saying it next to the field.
 *
 * @param dates `datetime-local` values; empty for a date the subscription does not have.
 * @param changed The dates the person changed: an untouched date in the past is not their mistake.
 * @param messages The texts, translated by the caller.
 * @param now Now, in milliseconds (a parameter for the tests).
 */
export function scheduleErrors(
	dates: Partial<Record<ScheduleDate, string>>,
	changed: ScheduleDate[],
	messages: { soon: string; afterStart: string; afterTrial: string; afterNextPayment: string },
	now = Date.now(),
): Partial<Record<ScheduleDate, string>> {
	const time = (key: ScheduleDate) => (dates[key] ? new Date(dates[key] as string).getTime() : 0);
	const errors: Partial<Record<ScheduleDate, string>> = {};
	const start = time('start');
	const trial = time('trial_end');
	const next = time('next_payment');
	const end = time('end');

	for (const key of ['trial_end', 'next_payment', 'end'] as const) {
		if (changed.includes(key) && time(key) && time(key) < now + 60 * 60 * 1000) {
			errors[key] = messages.soon;
		}
	}

	if (trial && start && trial <= start) errors.trial_end ??= messages.afterStart;
	if (next && start && next <= start) errors.next_payment ??= messages.afterStart;
	if (next && trial && next < trial) errors.next_payment ??= messages.afterTrial;
	if (end && trial && end < trial) errors.end ??= messages.afterTrial;
	if (end && next && end <= next) errors.end ??= messages.afterNextPayment;

	return errors;
}

/** A subscription plan, as the plugin's plan routes take and answer it. */
export interface SubscriptionPlan {
	id: string;
	subscription_period: string;
	subscription_period_interval: number;
	subscription_length: number;
	subscription_trial_period: string;
	subscription_trial_length: number;
	subscription_signup_fee: string;
	/** `inherit` (a percentage off the product price) or `fixed_discount`; products also have `override`. */
	subscription_pricing_method: string;
	subscription_discount: string;
	subscription_payment_sync_date: { day: number; month: number };
}

/**
 * A plan in one line, in the plugin's words where it has them: "every 2nd month, 12 renewals, 7-day
 * free trial".
 *
 * @param plan The plan.
 * @param labels The plugin's interval ("every 2nd") and period ("month") names, and the texts of the
 *               length and the trial (translated by the caller).
 */
export function describePlan(
	plan: Pick<SubscriptionPlan, 'subscription_period' | 'subscription_period_interval' | 'subscription_length' | 'subscription_trial_length' | 'subscription_trial_period'>,
	labels: { interval: (value: number) => string; period: (value: string) => string; length: (count: number) => string; trial: (count: number, period: string) => string },
): string {
	const parts = [`${labels.interval(plan.subscription_period_interval || 1)} ${labels.period(plan.subscription_period)}`];

	if (plan.subscription_length > 0) {
		parts.push(labels.length(plan.subscription_length));
	}

	if (plan.subscription_trial_length > 0) {
		parts.push(labels.trial(plan.subscription_trial_length, labels.period(plan.subscription_trial_period || 'day')));
	}

	return parts.join(', ');
}

/** Active (or pending cancellation) subscriptions of one billing period, from `reports/recurring`. */
export interface RecurringGroup {
	period: string;
	interval: number;
	status: 'active' | 'pending-cancel';
	subscriptions: number;
	total: number;
}

/** Sign-ups, renewals and cancellations of a period, from `reports/summary`. */
export interface SubscriptionsSummaryReport {
	signup_count: number;
	signup_revenue: number;
	renewal_count: number;
	renewal_revenue: number;
	cancel_count: number;
	currency: string;
}

/** Renewals due on one day, from `reports/upcoming`. */
export interface UpcomingRenewals {
	day: string;
	renewals: number;
	total: number;
}

/** Average days of each billing period, the year spread over its months. */
const PERIOD_DAYS: Record<string, number> = { day: 1, week: 7, month: 365.25 / 12, year: 365.25 };

/**
 * Monthly recurring revenue: what the active subscriptions bring in a month, each recurring total
 * spread over the days of its cycle ("R$ 120 every 3 months" is R$ 40 a month). Subscriptions waiting
 * for the end of their paid period are left out: they will not renew.
 */
export function monthlyRecurring(groups: RecurringGroup[]): number {
	return groups
		.filter((group) => group.status === 'active')
		.reduce((sum, group) => {
			const cycle = (PERIOD_DAYS[group.period] ?? PERIOD_DAYS.month!) * Math.max(1, group.interval);

			return sum + (group.total * PERIOD_DAYS.month!) / cycle;
		}, 0);
}

/** Subscribers counted by `monthlyRecurring()`'s groups: active ones, and those still paid until their end. */
export function subscriberCount(groups: RecurringGroup[]): { active: number; pendingCancel: number } {
	return groups.reduce(
		(count, group) => (group.status === 'active' ? { ...count, active: count.active + group.subscriptions } : { ...count, pendingCancel: count.pendingCancel + group.subscriptions }),
		{ active: 0, pendingCancel: 0 },
	);
}
