<script setup lang="ts">
import { computed } from 'vue';
import ChartBar from '@/charts/ChartBar.vue';
import { __ } from '@/core/i18n';
import CardState from './CardState.vue';
import StatRow from './StatRow.vue';
import { compactNumber, useCardQuery, useRange } from './shared';

/** Accounts on the site, how many signed up in the period, and when. */
const props = defineProps<{ dateRange?: [Date, Date] }>();

type UserAnalytics = {
	total_users?: number;
	users_in_range?: number;
	recent_users?: number;
	chart_data?: { labels: string[]; datasets: { label: string; data: number[] }[] };
};

const range = useRange(() => props.dateRange);
const users = useCardQuery<UserAnalytics>(
	() => ['user-analytics', range.value.fromIso, range.value.toIso],
	'flexify-dashboard/v1/user-analytics',
	() => ({ start_date: range.value.fromIso, end_date: range.value.toIso }),
);

const stats = computed(() => [
	{ label: __('Total'), value: compactNumber(users.data.value?.total_users ?? 0), icon: 'user' },
	{ label: __('In period'), value: compactNumber(users.data.value?.users_in_range ?? 0), icon: 'user-circle' },
	{ label: __('Recent'), value: compactNumber(users.data.value?.recent_users ?? 0), icon: 'clock' },
]);

const points = computed(() => {
	const chart = users.data.value?.chart_data;
	const values = chart?.datasets?.[0]?.data ?? [];

	return (chart?.labels ?? []).map((label, index) => ({ label, value: Number(values[index] ?? 0) }));
});
</script>

<template>
	<CardState v-if="users.isLoading.value" state="loading" :rows="4" />
	<CardState v-else-if="users.error.value || !users.data.value" state="error" />
	<div v-else>
		<StatRow :stats="stats" />
		<ChartBar v-if="points.length" :data="points" :label="__('New users per day')" :height="180" />
	</div>
</template>
