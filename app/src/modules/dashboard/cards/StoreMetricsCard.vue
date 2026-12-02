<script setup lang="ts">
import { computed } from 'vue';
import Sparkline from '@/charts/Sparkline.vue';
import { __ } from '@/core/i18n';
import Skeleton from '@/ui/Skeleton.vue';
import TrendBadge from '@/ui/TrendBadge.vue';
import CardState from './CardState.vue';
import { money } from './shared';
import { useStoreMetrics } from './store';

/** The store in four figures — net revenue, orders, customers, average ticket — against the previous period. */
const props = defineProps<{ dateRange?: [Date, Date] }>();

const { metrics, active, loading, error, currency } = useStoreMetrics(() => props.dateRange);

const figures = computed(() => [
	{
		label: __('Net revenue'),
		value: money(metrics.value.revenue?.net, currency.value),
		change: metrics.value.comparison?.revenue,
		trend: metrics.value.revenue?.chart_data?.datasets?.find((dataset) => dataset.data.length)?.data,
	},
	{ label: __('Orders'), value: (metrics.value.orders_received ?? 0).toLocaleString(), change: metrics.value.comparison?.orders },
	{ label: __('Customers'), value: (metrics.value.customers?.total ?? 0).toLocaleString(), change: metrics.value.customers?.change_percentage },
	{ label: __('Average ticket'), value: money(metrics.value.average_ticket, currency.value), change: metrics.value.comparison?.average_ticket },
]);
</script>

<template>
	<CardState v-if="!active" state="empty" icon="store" :message="__('Activate WooCommerce to see the store metrics here.')" />
	<CardState v-else-if="error" state="error" />
	<div v-else class="-my-4 grid grid-cols-1 divide-y divide-gray-100 dark:divide-gray-800 @lg:grid-cols-2 @lg:gap-x-6 @lg:divide-y-0 @5xl:grid-cols-4 @5xl:gap-x-0 @5xl:divide-x">
		<div v-for="figure in figures" :key="figure.label" class="flex min-w-0 items-end justify-between gap-3 py-4 @5xl:px-6 @5xl:first:ps-0 @5xl:last:pe-0">
			<div class="min-w-0">
				<p class="truncate text-theme-sm text-gray-500 dark:text-gray-400">{{ figure.label }}</p>
				<Skeleton v-if="loading" width="6rem" height="1.75rem" class="mt-1" />
				<p v-else class="mt-1 truncate text-title-xs font-bold text-gray-800 dark:text-white/90">{{ figure.value }}</p>
				<p v-if="!loading && figure.change !== undefined" class="mt-1.5 flex flex-wrap items-center gap-1.5 text-theme-xs text-gray-500 dark:text-gray-400">
					<TrendBadge :value="figure.change" />
					{{ __('vs previous period') }}
				</p>
			</div>
			<Sparkline v-if="!loading && figure.trend" :values="figure.trend" :width="96" :height="36" :class="['shrink-0', (figure.change ?? 0) >= 0 ? 'text-ui-success' : 'text-ui-danger']" />
		</div>
	</div>
</template>
