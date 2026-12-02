import type { MaybeRefOrGetter } from 'vue';
import { toValue } from 'vue';
import { __ } from '@/core/i18n';
import { useCardQuery, useRange } from './shared';

/**
 * The analytics cards all read `flexify-dashboard/v1/analytics/stats`, which answers for the provider
 * the site configured (the plugin's own tracking or Google Analytics). A provider that cannot answer
 * says so in `_error`, which the card shows instead of an empty chart.
 */

export const STATS_ENDPOINT = 'flexify-dashboard/v1/analytics/stats';

export type WithProviderError = { _error?: string; _provider?: string };

export type StatsRow = {
	page_url?: string;
	page_title?: string;
	country_code?: string;
	referrer?: string;
	referrer_domain?: string;
	device_type?: string;
	total_views?: number | string;
	views?: number | string;
	total_unique_visitors?: number | string;
	unique_visitors?: number | string;
};

export type RankedRow = { key: string; label: string; views: number; visitors: number };

/** One `stat_type` of the stats route for the period, cached per type and period. */
export function useStats<T>(statType: string, dateRange: MaybeRefOrGetter<[Date, Date] | undefined>, extra: Record<string, unknown> = {}) {
	const range = useRange(dateRange);

	return useCardQuery<T & WithProviderError>(
		() => ['analytics', statType, range.value.fromIso, range.value.toIso, extra],
		STATS_ENDPOINT,
		() => ({ start_date: range.value.fromIso, end_date: range.value.toIso, stat_type: statType, ...toValue(extra) }),
	);
}

/** The providers answer in three shapes: a bare list, `{ data }` or `{ rows }`. */
export const toRows = (payload: unknown): StatsRow[] => {
	if (Array.isArray(payload)) {
		return payload as StatsRow[];
	}

	const wrapped = payload as { data?: unknown; rows?: unknown } | null;

	if (Array.isArray(wrapped?.data)) {
		return wrapped.data as StatsRow[];
	}

	return Array.isArray(wrapped?.rows) ? (wrapped.rows as StatsRow[]) : [];
};

const views = (row: StatsRow) => Number(row.total_views ?? row.views ?? 0) || 0;
const visitors = (row: StatsRow) => Number(row.total_unique_visitors ?? row.unique_visitors ?? 0) || 0;

/** Rows added up per key (page, country, referrer…), the busiest first. */
export const groupRows = (rows: StatsRow[], keyOf: (row: StatsRow) => string, limit = 10): RankedRow[] => {
	const totals = new Map<string, RankedRow>();

	rows.forEach((row) => {
		const key = keyOf(row) || __('Unknown');
		const current = totals.get(key) ?? { key, label: row.page_title || key, views: 0, visitors: 0 };

		current.views += views(row);
		current.visitors += visitors(row);
		totals.set(key, current);
	});

	return [...totals.values()].sort((left, right) => right.views - left.views).slice(0, limit);
};

/** Percentage change from the previous period, to one decimal; none when there was nothing before. */
export const change = (current: number, previous: number): number | null => (previous ? Math.round(((current - previous) / previous) * 1000) / 10 : null);
