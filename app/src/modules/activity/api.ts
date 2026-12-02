import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { query } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import type { Activity, ActivityStats } from './activity';
import { refreshQueries } from '@/core/queries';

/** The activity log: what was done on the site, by whom and when (`flexify-dashboard/v1/activity-log`). */

/** The filters of the log, as the address holds them. */
export interface ActivityParams {
	search: string;
	action: string;
	object_type: string;
	user_id: string;
	date_from: string;
	date_to: string;
	page: number;
	per_page: number;
	orderby: string;
	order: string;
}

/**
 * One page of the log. The page on screen stays while the next one loads.
 *
 * @param params The filters.
 */
export function useActivities(params: MaybeRefOrGetter<ActivityParams>) {
	const { panel } = useApi();

	return useQuery({
		key: () => ['activity', toValue(params)] as never,
		placeholderData: (previous) => previous,
		query: () => {
			const p = toValue(params);

			return panel.requestPage<Activity>(
				`activity-log${query({
					page: p.page,
					per_page: p.per_page,
					search: p.search,
					orderby: p.orderby,
					order: p.order,
					action: p.action === 'all' ? undefined : p.action,
					object_type: p.object_type === 'all' ? undefined : p.object_type,
					user_id: p.user_id,
					date_from: p.date_from,
					date_to: p.date_to,
				})}`,
			);
		},
	});
}

/**
 * One entry.
 *
 * @param id The entry, or `null` while there is none.
 */
export function useActivity(id: MaybeRefOrGetter<number | null>) {
	const { panel } = useApi();

	return useQuery({
		key: () => ['activity-entry', toValue(id) ?? 0],
		enabled: () => Boolean(toValue(id)),
		query: ({ signal }) => panel.request<Activity>('GET', `activity-log/${toValue(id)}`, undefined, { signal }),
	});
}

/**
 * The counts behind the filters: the filters offer only what the log actually holds.
 *
 * @param dateFrom Start of the period, or empty.
 * @param dateTo End of the period, or empty.
 */
export function useActivityStats(dateFrom: MaybeRefOrGetter<string>, dateTo: MaybeRefOrGetter<string>) {
	const { panel } = useApi();

	return useQuery({
		key: () => ['activity-stats', toValue(dateFrom), toValue(dateTo)],
		staleTime: 60_000,
		query: ({ signal }) => panel.request<ActivityStats>('GET', `activity-log/stats${query({ date_from: toValue(dateFrom), date_to: toValue(dateTo) })}`, undefined, { signal }),
	});
}

/** Remove the entries older than the period the plugin keeps. */
export function useActivityCleanup() {
	const { panel } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	return useMutation({
		mutation: () => panel.request<{ deleted?: number }>('POST', 'activity-log/cleanup'),
		onSuccess: (result) => {
			toasts.success(result?.deleted ? sprintf(__('%d old entries removed'), result.deleted) : __('Old entries removed'));
			refreshQueries(cache, ['activity']);
			refreshQueries(cache, ['activity-stats']);
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});
}
