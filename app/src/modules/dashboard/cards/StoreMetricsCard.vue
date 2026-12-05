<script setup lang="ts">
import { computed } from 'vue';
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
	},
	{ label: __('Orders'), value: (metrics.value.orders_received ?? 0).toLocaleString(), change: metrics.value.comparison?.orders },
	{ label: __('Customers'), value: (metrics.value.customers?.total ?? 0).toLocaleString(), change: metrics.value.customers?.change_percentage },
	{ label: __('Average ticket'), value: money(metrics.value.average_ticket, currency.value), change: metrics.value.comparison?.average_ticket },
]);
</script>

<template>
	<CardState v-if="!active" state="empty" icon="store" :message="__('Activate WooCommerce to see the store metrics here.')" />
	<CardState v-else-if="error" state="error" />
	<div v-else class="fd:-my-4 fd:grid fd:grid-cols-1 fd:divide-y fd:divide-gray-100 fd:dark:divide-gray-800 fd:@lg:grid-cols-2 fd:@lg:gap-x-6 fd:@lg:divide-y-0 fd:@5xl:grid-cols-4 fd:@5xl:gap-x-0 fd:@5xl:divide-x">
		<div v-for="figure in figures" :key="figure.label" class="fd:flex fd:min-w-0 fd:items-end fd:justify-between fd:gap-3 fd:py-4 fd:@5xl:px-6 fd:@5xl:first:ps-0 fd:@5xl:last:pe-0">
			<div class="fd:min-w-0">
				<p class="fd:truncate fd:text-theme-sm fd:text-gray-500 fd:dark:text-gray-400">{{ figure.label }}</p>
				<Skeleton v-if="loading" width="6rem" height="1.75rem" class="fd:mt-1" />
				<p v-else class="fd:mt-1 fd:truncate fd:text-title-xs fd:font-bold fd:text-gray-800 fd:dark:text-white/90">{{ figure.value }}</p>
				<p v-if="!loading && figure.change !== undefined" class="fd:mt-1.5 fd:flex fd:flex-wrap fd:items-center fd:gap-1.5 fd:text-theme-xs fd:text-gray-500 fd:dark:text-gray-400">
					<TrendBadge :value="figure.change" />
					{{ __('vs previous period') }}
				</p>
			</div>
		</div>
	</div>
</template>
