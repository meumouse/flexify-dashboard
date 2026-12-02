<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { computed } from 'vue';
import { errorMessage } from '@/core/errors';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import Skeleton from '@/ui/Skeleton.vue';
import TrendBadge from '@/ui/TrendBadge.vue';
import { percentChange, rangeParams } from '@/shared/woo/reportPeriods';
import { useWooApi, withQuery } from '../api';
import { useReportFormat } from './format';
import { usePeriod } from './usePeriod';

/** The overview: the store's key numbers for the period against the compared one, and the leaderboards. */

interface Indicator {
	stat: string;
	label: string;
	format: 'currency' | 'number';
	value: number | null;
}

interface Leaderboard {
	id: string;
	label: string;
	headers: { label: string }[];
	rows: { display: string; value: number | string }[][];
}

const STATS = [
	'revenue/total_sales',
	'revenue/net_revenue',
	'orders/orders_count',
	'orders/avg_order_value',
	'products/items_sold',
	'revenue/refunds',
	'coupons/orders_count',
	'taxes/total_tax',
	'revenue/shipping',
	'downloads/download_count',
].join(',');

const { analytics } = useWooApi();
const format = useReportFormat();
const { range, previous } = usePeriod();

const indicatorsOf = (window: typeof range.value) => ({ stats: STATS, ...rangeParams(window) });

const current = useQuery<Indicator[]>({ key: () => ['woo', 'analytics', 'indicators', indicatorsOf(range.value)], query: () => analytics.request('GET', withQuery('reports/performance-indicators', indicatorsOf(range.value))) });
const compared = useQuery<Indicator[]>({
	key: () => ['woo', 'analytics', 'indicators', indicatorsOf(previous.value)],
	query: () => analytics.request('GET', withQuery('reports/performance-indicators', indicatorsOf(previous.value))),
});
const leaderboards = useQuery<Leaderboard[]>({
	key: () => ['woo', 'analytics', 'leaderboards', rangeParams(range.value)],
	query: () => analytics.request('GET', withQuery('leaderboards', { ...rangeParams(range.value), per_page: 5 })),
});

const indicators = computed(() =>
	(current.data.value ?? []).map((item) => {
		const before = (compared.data.value ?? []).find((other) => other.stat === item.stat);

		return { ...item, change: before ? percentChange(Number(item.value ?? 0), Number(before.value ?? 0)) : null };
	}),
);

/** The report a stat belongs to, for its link. */
const reportOf = (stat: string) => `/report/${stat.split('/')[0]}`;
</script>

<template>
	<div class="flex flex-col gap-6">
		<Notice v-if="current.error.value" tone="error">{{ errorMessage(current.error.value) }}</Notice>

		<Card :title="__('Performance')">
			<Skeleton v-if="current.isPending.value" height="8rem" />
			<ul v-else class="grid grid-cols-2 gap-3 @3xl:grid-cols-5" :aria-label="__('Performance')">
				<li v-for="item in indicators" :key="item.stat" class="flex flex-col gap-1 rounded-xl border border-ui-border p-3">
					<Link :to="reportOf(item.stat)" class="text-theme-xs">{{ item.label }}</Link>
					<span class="text-theme-lg font-semibold tabular-nums text-ui-text">{{ format(item.value, item.format === 'currency' ? 'currency' : 'number') }}</span>
					<TrendBadge v-if="!compared.isPending.value" :value="item.change" :inverse="item.stat === 'revenue/refunds'" />
				</li>
			</ul>
		</Card>

		<div class="grid gap-6 @3xl:grid-cols-2">
			<Skeleton v-if="leaderboards.isPending.value" height="16rem" rounded="card" />
			<Card v-for="board in leaderboards.data.value ?? []" :key="board.id" :title="board.label">
				<EmptyState v-if="!board.rows.length" icon="bar-chart" :title="__('Nothing in this period')" />
				<table v-else class="w-full text-theme-sm">
					<caption class="sr-only">{{ board.label }}</caption>
					<thead>
						<tr>
							<th v-for="(header, index) in board.headers" :key="index" scope="col" :class="['pb-2 text-theme-xs font-medium text-ui-muted', index ? 'text-right' : 'text-left']">{{ header.label }}</th>
						</tr>
					</thead>
					<tbody>
						<tr v-for="(row, rowIndex) in board.rows" :key="rowIndex" class="border-t border-ui-border">
							<td v-for="(cell, index) in row" :key="index" :class="['py-2', index ? 'text-right tabular-nums' : 'text-left']">{{ htmlToText(cell.display) }}</td>
						</tr>
					</tbody>
				</table>
			</Card>
		</div>
	</div>
</template>
