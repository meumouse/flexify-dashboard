<script setup lang="ts">
import { computed } from 'vue';
import ChartDonut from '@/charts/ChartDonut.vue';
import { __, sprintf } from '@/core/i18n';
import CardState from './CardState.vue';
import { money } from './shared';
import { useStoreMetrics } from './store';

/** Revenue by the kind of source the orders came from, as a donut with the figures beside it. */
const props = defineProps<{ dateRange?: [Date, Date] }>();

const COLORS = ['#008aff', '#12b76a', '#f79009', '#0ba5ec', '#7a5af8', '#fb6514', '#98a2b3'];

const { metrics, active, loading, error, currency } = useStoreMetrics(() => props.dateRange);

const channels = computed(() => metrics.value.channels ?? []);
const segments = computed(() => channels.value.map((channel, index) => ({ label: channel.label, value: channel.revenue, color: COLORS[index % COLORS.length] })));
</script>

<template>
	<CardState v-if="!active" state="empty" icon="store" :message="__('Activate WooCommerce to see the store metrics here.')" />
	<CardState v-else-if="loading" state="loading" :rows="4" />
	<CardState v-else-if="error" state="error" />
	<CardState v-else-if="!channels.length" state="empty" icon="cart" :message="__('No sales in this period.')" />
	<div v-else class="fd:flex fd:flex-col fd:items-center fd:gap-4 fd:@lg:flex-row">
		<div class="fd:w-full fd:max-w-56 fd:shrink-0">
			<ChartDonut :segments="segments" :label="__('Revenue by channel')" :total-label="__('Total')" />
		</div>
		<ul class="fd:grid fd:w-full fd:min-w-0 fd:gap-3">
			<li v-for="(channel, index) in channels" :key="channel.key" class="fd:flex fd:items-center fd:gap-3 fd:text-theme-sm">
				<span class="fd:size-2.5 fd:shrink-0 fd:rounded-full" :style="{ backgroundColor: COLORS[index % COLORS.length] }" aria-hidden="true" />
				<span class="fd:min-w-0 fd:flex-1 fd:truncate fd:text-gray-700 fd:dark:text-gray-300">{{ channel.label }}</span>
				<span class="fd:shrink-0 fd:text-gray-500 fd:dark:text-gray-400">{{ sprintf(__('%s orders'), channel.orders.toLocaleString()) }}</span>
				<span class="fd:shrink-0 fd:font-medium fd:text-gray-800 fd:dark:text-white/90">{{ money(channel.revenue, currency) }}</span>
			</li>
		</ul>
	</div>
</template>
