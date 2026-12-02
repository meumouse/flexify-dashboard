<script setup lang="ts">
import { computed } from 'vue';
import ApexChart from '@/charts/ApexChart.vue';
import { __ } from '@/core/i18n';
import CardState from './CardState.vue';
import { money } from './shared';
import { useStoreMetrics } from './store';

/** Revenue over the period, gross and net, per day, week or month as the server grouped it. */
const props = defineProps<{ dateRange?: [Date, Date] }>();

const { metrics, active, loading, error, currency } = useStoreMetrics(() => props.dateRange);

const chart = computed(() => metrics.value.revenue?.chart_data);
const series = computed(() => (chart.value?.datasets ?? []).map((dataset) => ({ name: dataset.label, data: dataset.data })));
const format = (value: number) => money(value, currency.value);
</script>

<template>
	<CardState v-if="!active" state="empty" icon="store" :message="__('Activate WooCommerce to see the store metrics here.')" />
	<CardState v-else-if="loading" state="loading" :rows="5" />
	<CardState v-else-if="error" state="error" />
	<CardState v-else-if="!series.length" state="empty" icon="dollar" :message="__('No sales in this period.')" />
	<ApexChart v-else type="area" :series="series" :categories="chart?.labels ?? []" :format="format" :label="__('Revenue over the period')" :height="288" />
</template>
