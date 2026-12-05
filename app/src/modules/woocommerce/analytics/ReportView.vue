<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import ApexChart from '@/charts/ApexChart.vue';
import { useToasts } from '@/composables/useToasts';
import { downloadText } from '@/core/download';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { applyFilters } from '@/shared/hooks.js';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Notice from '@/ui/Notice.vue';
import Pagination from '@/ui/Pagination.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import TrendBadge from '@/ui/TrendBadge.vue';
import { percentChange, rangeParams } from '@/shared/woo/reportPeriods';
import { extendReport, reportCsv, reportDefinitions, valueAt, type ReportExtension } from '@/shared/woo/reports';
import { fetchAll, useWooApi, withQuery } from '../api';
import type { ListPage } from '../queries';
import { analyticsBoot } from './boot';
import { useReportFormat } from './format';
import { usePeriod } from './usePeriod';

/**
 * Any Analytics report, drawn from its definition (`shared/woo/reports.ts`): the totals of the period
 * against the compared one, the chart of the chosen total over time, and the table, sorted and
 * paginated by the route, exported as CSV.
 */

interface Stats {
	totals: Record<string, number>;
	intervals: { interval: string; date_start: string; subtotals: Record<string, number> }[];
}

const route = useRoute();
const toasts = useToasts();
const { analytics } = useWooApi();
const format = useReportFormat();
const { range, previous, interval } = usePeriod();

const boot = analyticsBoot();
const own = computed(() => reportDefinitions(__).find((item) => item.key === route.params.report) ?? reportDefinitions(__)[0]);

// What extensions add to this report: declared in PHP (`flexify-dashboard/woocommerce/analytics-reports`)
// or by a script (`flexify-dashboard/analytics/report`). The values are in the `wc-analytics` answer.
const scripted = ref<ReportExtension | null>(null);

watch(
	() => own.value.key,
	async (key) => {
		scripted.value = null;

		const declared: unknown = await applyFilters('flexify-dashboard/analytics/report', { metrics: [], columns: [] }, { report: key });

		if (own.value.key === key) {
			scripted.value = declared as ReportExtension;
		}
	},
	{ immediate: true },
);

const report = computed(() => extendReport(extendReport(own.value, boot.reports?.[own.value.key]), scripted.value));
const metric = ref('');

watch(report, (value) => (metric.value = value.metrics[0].key), { immediate: true });

const statsParams = (window: typeof range.value) => ({ ...rangeParams(window), interval: interval.value, per_page: 100 });

const statsEndpoint = computed(() => report.value.statsEndpoint ?? report.value.endpoint);

const current = useQuery<Stats>({
	key: () => ['woo', 'analytics', statsEndpoint.value, 'stats', statsParams(range.value)],
	query: () => analytics.request('GET', withQuery(`reports/${statsEndpoint.value}/stats`, statsParams(range.value))),
});
const compared = useQuery<Stats>({
	key: () => ['woo', 'analytics', statsEndpoint.value, 'stats', statsParams(previous.value)],
	query: () => analytics.request('GET', withQuery(`reports/${statsEndpoint.value}/stats`, statsParams(previous.value))),
});

const tiles = computed(() =>
	report.value.metrics.map((item) => {
		const value = Number(current.data.value?.totals?.[item.key] ?? 0);
		const before = Number(compared.data.value?.totals?.[item.key] ?? 0);

		return { ...item, value, change: percentChange(value, before) };
	}),
);

const chosen = computed(() => report.value.metrics.find((item) => item.key === metric.value) ?? report.value.metrics[0]);
const chartSeries = computed(() => [
	{ name: __('Selected period'), data: (current.data.value?.intervals ?? []).map((row) => Number(row.subtotals[chosen.value.key] ?? 0)) },
	{ name: __('Compared period'), data: (compared.data.value?.intervals ?? []).map((row) => Number(row.subtotals[chosen.value.key] ?? 0)) },
]);
const chartCategories = computed(() => (current.data.value?.intervals ?? []).map((row) => format(row.date_start, 'date')));

/* The table ---------------------------------------------------------------------------------------- */

const page = ref(1);
const perPage = ref(25);
const orderby = ref('');
const order = ref<'asc' | 'desc'>('desc');

watch([report, range], () => {
	page.value = 1;
	orderby.value = report.value.orderby ?? '';
});

const tableParams = computed(() => ({
	...rangeParams(range.value),
	page: page.value,
	per_page: perPage.value,
	...(orderby.value ? { orderby: orderby.value, order: order.value } : {}),
	...(report.value.extended ? { extended_info: 'true' } : {}),
}));

const rowsQuery = useQuery<ListPage<Record<string, unknown>>>({
	key: () => ['woo', 'analytics', report.value.endpoint, 'rows', tableParams.value],
	query: () => analytics.requestPage(withQuery(`reports/${report.value.endpoint}`, tableParams.value)),
	enabled: () => !report.value.fromIntervals,
	placeholderData: (previousPage) => previousPage,
});

const intervalRows = computed(() => [...(current.data.value?.intervals ?? [])].reverse());
const rows = computed<Record<string, unknown>[]>(() =>
	report.value.fromIntervals ? intervalRows.value.slice((page.value - 1) * perPage.value, page.value * perPage.value) : (rowsQuery.data.value?.items ?? []),
);
const totalPages = computed(() => (report.value.fromIntervals ? Math.ceil(intervalRows.value.length / perPage.value) : (rowsQuery.data.value?.totalPages ?? 0)));
const tableLoading = computed(() => (report.value.fromIntervals ? current.isPending.value : rowsQuery.isPending.value));
const tableError = computed(() => (report.value.fromIntervals ? current.error.value : rowsQuery.error.value));

const columns = computed<TableColumn[]>(() =>
	report.value.columns.map((column, index) => ({ key: `c${index}`, label: column.label, hideOnMobile: column.hideOnMobile, align: ['currency', 'number', 'percent'].includes(column.format) ? 'right' : 'left' })),
);
const tableRows = computed(() => rows.value.map((row, index) => ({ _key: index, ...Object.fromEntries(report.value.columns.map((column, position) => [`c${position}`, format(valueAt(row, column.key), column.format)])) })));

const sortOptions = computed(() =>
	report.value.columns.filter((column) => column.orderby).flatMap((column) => [
		{ value: `${column.orderby}:desc`, label: sprintf(__('%s, high to low'), column.label) },
		{ value: `${column.orderby}:asc`, label: sprintf(__('%s, low to high'), column.label) },
	]),
);
const sort = computed({
	get: () => (orderby.value ? `${orderby.value}:${order.value}` : ''),
	set: (value: string) => {
		const [by, direction] = value.split(':');

		orderby.value = by;
		order.value = direction === 'asc' ? 'asc' : 'desc';
		page.value = 1;
	},
});

const exporting = ref(false);

async function exportCsv(): Promise<void> {
	exporting.value = true;

	try {
		const all = report.value.fromIntervals
			? intervalRows.value
			: await fetchAll<Record<string, unknown>>(analytics, `reports/${report.value.endpoint}`, { ...tableParams.value, page: undefined, per_page: undefined });

		downloadText(`${report.value.key}-${range.value.from}-${range.value.to}.csv`, reportCsv(report.value.columns, all, format));
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		exporting.value = false;
	}
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6">
		<Notice v-if="current.error.value" tone="error">{{ errorMessage(current.error.value) }}</Notice>

		<ul class="fd:grid fd:grid-cols-2 fd:gap-3 fd:@3xl:grid-cols-4" :aria-label="__('Totals')">
			<li v-for="tile in tiles" :key="tile.key">
				<button
					type="button"
					:aria-pressed="metric === tile.key"
					:class="[
						'fd:flex fd:h-full fd:w-full fd:flex-col fd:items-start fd:gap-1 fd:rounded-2xl fd:border fd:bg-(--fd-ui-card-bg) fd:p-4 fd:text-left fd:transition-colors',
						metric === tile.key ? 'fd:border-ui-primary' : 'fd:border-(--fd-ui-card-border) fd:hover:border-ui-primary/50',
					]"
					@click="metric = tile.key"
				>
					<span class="fd:text-theme-xs fd:text-ui-muted">{{ tile.label }}</span>
					<Skeleton v-if="current.isPending.value" width="6rem" />
					<span v-else class="fd:text-theme-lg fd:font-semibold fd:tabular-nums fd:text-ui-text">{{ format(tile.value, tile.format) }}</span>
					<TrendBadge v-if="!compared.isPending.value" :value="tile.change" :inverse="tile.inverse" />
				</button>
			</li>
		</ul>

		<Card :title="chosen.label" :description="__('The selected period against the compared one.')">
			<Skeleton v-if="current.isPending.value" height="18rem" />
			<ApexChart
				v-else
				type="area"
				:series="chartSeries"
				:categories="chartCategories"
				:label="sprintf(__('%s over time'), chosen.label)"
				:height="288"
				:format="(value: number) => format(value, chosen.format)"
			/>
		</Card>

		<Card flush>
			<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3 fd:p-4">
				<h2 class="fd:font-semibold fd:text-ui-text">{{ report.label }}</h2>
				<div class="fd:ms-auto fd:flex fd:w-full fd:flex-col fd:gap-2 fd:sm:w-auto fd:sm:flex-row">
					<Select v-if="sortOptions.length" v-model="sort" :options="sortOptions" :aria-label="__('Sort')" class="fd:w-full fd:sm:w-64" />
					<Button variant="outline" icon="arrow-in-down-square-half" :loading="exporting" @click="exportCsv">{{ __('Download CSV') }}</Button>
				</div>
			</div>
			<div class="fd:border-t fd:border-ui-border">
				<Table :columns="columns" :rows="tableRows" row-key="_key" :loading="tableLoading" :error="tableError" :caption="report.label">
					<template #empty>
						<EmptyState icon="bar-chart" :title="__('Nothing in this period')" />
					</template>
				</Table>
			</div>
			<div v-if="totalPages > 1" class="fd:border-t fd:border-ui-border fd:p-4">
				<Pagination v-model="page" :total-pages="totalPages" />
			</div>
		</Card>
	</div>
</template>
