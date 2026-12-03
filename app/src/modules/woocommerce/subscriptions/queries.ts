import { useQuery, type EntryKey } from '@pinia/colada';
import { useNamespace, PANEL_NAMESPACE } from '@/core/api';
import type { SubscriptionRow, SubscriptionsBulkResult, SubscriptionsSummary } from '@/shared/woo/subscriptions';
import { cleanParams, useWooApi, withQuery } from '../api';
import { useWooMutation, type ListPage } from '../queries';

/** Cache keys of the subscriptions screen, under `['woo', 'subscriptions']` like the rest of the store. */
export const subscriptionKeys = {
	root: ['woo', 'subscriptions'],
	list: (params: Record<string, string | number | boolean>) => ['woo', 'subscriptions', 'list', params],
	summary: ['woo', 'subscriptions', 'summary'],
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

/** Change, bin, restore or delete subscriptions; the list and the counters reload after. */
export function useSubscriptionsBulk() {
	const { fd } = useWooApi();

	return useWooMutation<SubscriptionsBulkResult, { ids: number[]; action: string }>((payload) => fd<SubscriptionsBulkResult>('POST', 'subscriptions/bulk', payload), [subscriptionKeys.root]);
}
