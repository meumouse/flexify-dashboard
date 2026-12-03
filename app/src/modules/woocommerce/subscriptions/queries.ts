import { useQuery, type EntryKey } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useNamespace, PANEL_NAMESPACE } from '@/core/api';
import type { Subscription, SubscriptionActionResult, SubscriptionContext, SubscriptionRow, SubscriptionsBulkResult, SubscriptionsSummary } from '@/shared/woo/subscriptions';
import { cleanParams, useWooApi, withQuery } from '../api';
import { orderKeys, useWooMutation, type ListPage } from '../queries';

/** Cache keys of the subscriptions screen, under `['woo', 'subscriptions']` like the rest of the store. */
export const subscriptionKeys = {
	root: ['woo', 'subscriptions'],
	list: (params: Record<string, string | number | boolean>) => ['woo', 'subscriptions', 'list', params],
	summary: ['woo', 'subscriptions', 'summary'],
	subscription: (id: number) => ['woo', 'subscriptions', 'item', id],
	context: (id: number) => ['woo', 'subscriptions', 'context', id],
	plans: ['woo', 'subscriptions', 'plans'],
} satisfies Record<string, EntryKey | ((...args: never[]) => EntryKey)>;

/**
 * A page of the subscriptions list (`flexify-dashboard/v1/woocommerce/subscriptions`), keeping the
 * page on screen while the next one loads.
 *
 * @param params The filters, as the address keeps them.
 */
export function useSubscriptions(params: () => Record<string, unknown>) {
	const panel = useNamespace(PANEL_NAMESPACE);

	return useQuery<ListPage<SubscriptionRow>>({
		key: () => subscriptionKeys.list(cleanParams(params())),
		query: () => panel.requestPage<SubscriptionRow>(withQuery('woocommerce/subscriptions', cleanParams(params()))),
		placeholderData: (previous) => previous,
	});
}

/** Subscriptions per status, for the tabs. */
export function useSubscriptionsSummary() {
	const { fd } = useWooApi();

	return useQuery<SubscriptionsSummary>({
		key: subscriptionKeys.summary,
		query: () => fd<SubscriptionsSummary>('GET', 'subscriptions/summary'),
	});
}

/** Change, bin, restore or delete subscriptions; the list, the counters and their notes reload after. */
export function useSubscriptionsBulk() {
	const { fd } = useWooApi();

	return useWooMutation<SubscriptionsBulkResult, { ids: number[]; action: string }>((payload) => fd<SubscriptionsBulkResult>('POST', 'subscriptions/bulk', payload), [subscriptionKeys.root, ['woo', 'order-notes']]);
}

/** A subscription as `wc/v3/subscriptions/{id}` answers it: addresses, items, totals and dates. */
export function useSubscription(id: MaybeRefOrGetter<number>) {
	const { wc } = useWooApi();

	return useQuery<Subscription>({
		key: () => subscriptionKeys.subscription(toValue(id)),
		enabled: () => toValue(id) > 0,
		query: ({ signal }) => wc.request<Subscription>('GET', `subscriptions/${toValue(id)}`, undefined, { signal }),
	});
}

/** What the plugin allows for a subscription now, its orders, payments and actions. */
export function useSubscriptionContext(id: MaybeRefOrGetter<number>) {
	const { fd } = useWooApi();

	return useQuery<SubscriptionContext>({
		key: () => subscriptionKeys.context(toValue(id)),
		enabled: () => toValue(id) > 0,
		query: ({ signal }) => fd<SubscriptionContext>('GET', `subscriptions/${toValue(id)}/context`, undefined, { signal }),
	});
}

/** Run an action of the subscription's "Actions" menu; everything about subscriptions and orders reloads after. */
export function useSubscriptionAction(id: MaybeRefOrGetter<number>) {
	const { fd } = useWooApi();

	return useWooMutation<SubscriptionActionResult, string>((action) => fd<SubscriptionActionResult>('POST', `subscriptions/${toValue(id)}/action`, { action }), () => [subscriptionKeys.root, orderKeys.ordersRoot, orderKeys.notes(toValue(id))]);
}
