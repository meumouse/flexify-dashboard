<script setup lang="ts">
import { computed } from 'vue';
import ApexChart from '@/charts/ApexChart.vue';
import { __ } from '@/core/i18n';
import Notice from '@/ui/Notice.vue';
import CardState from './CardState.vue';
import type { WithProviderError } from './analytics';
import { useCardQuery, useRange } from './shared';

/** Page views and visitors per day over the period. */
const props = defineProps<{ dateRange?: [Date, Date] }>();

type ChartPayload = WithProviderError & { labels?: string[]; datasets?: { label: string; data: number[] }[] };

const range = useRange(() => props.dateRange);
const chart = useCardQuery<ChartPayload>(
	() => ['analytics', 'chart', range.value.fromIso, range.value.toIso],
	'flexify-dashboard/v1/analytics/chart',
	() => ({ start_date: range.value.fromIso, end_date: range.value.toIso, chart_type: 'both' }),
);

const data = computed(() => chart.data.value ?? {});
const series = computed(() => (data.value.datasets ?? []).map((dataset) => ({ name: dataset.label, data: dataset.data })));
</script>

<template>
	<CardState v-if="chart.isLoading.value" state="loading" :rows="5" />
	<CardState v-else-if="chart.error.value" state="error" />
	<Notice v-else-if="data._error" tone="warning">{{ data._error }}</Notice>
	<CardState v-else-if="!series.length" state="empty" icon="eye" :message="__('No page views in this period.')" />
	<ApexChart v-else type="area" :series="series" :categories="data.labels ?? []" :label="__('Page views and visitors per day')" />
</template>
