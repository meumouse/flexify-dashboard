<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import Notice from '@/ui/Notice.vue';
import CardState from './CardState.vue';
import StatRow from './StatRow.vue';
import { change, useStats } from './analytics';
import { compactNumber } from './shared';

/**
 * The overview of the analytics in the period, against the period before it. `variant` picks the
 * figures: `traffic` (views and visitors) or `engagement` (bounce rate, time on page, sessions).
 * Both read the same `overview` answer, which the cache fetches once.
 */
const props = withDefaults(defineProps<{ dateRange?: [Date, Date]; variant?: 'traffic' | 'engagement' }>(), { dateRange: undefined, variant: 'traffic' });

type Overview = {
	total_views?: number;
	total_unique_visitors?: number;
	avg_bounce_rate?: number;
	avg_time_on_page?: number;
	total_sessions?: number;
	avg_pages_per_session?: number;
	comparison?: { total_views?: number; total_unique_visitors?: number; avg_bounce_rate?: number; avg_time_on_page?: number };
};

const overview = useStats<Overview>('overview', () => props.dateRange);
const data = computed(() => overview.data.value ?? {});

const duration = (seconds: number) => `${Math.floor(seconds / 60)}m ${String(Math.round(seconds) % 60).padStart(2, '0')}s`;

const stats = computed(() => {
	const now = data.value;
	const before = now.comparison ?? {};

	return props.variant === 'traffic'
		? [
				{ label: __('Views'), value: compactNumber(now.total_views ?? 0), icon: 'eye', trend: change(now.total_views ?? 0, before.total_views ?? 0) },
				{ label: __('Unique visitors'), value: compactNumber(now.total_unique_visitors ?? 0), icon: 'user', trend: change(now.total_unique_visitors ?? 0, before.total_unique_visitors ?? 0) },
			]
		: [
				{ label: __('Bounce rate'), value: `${Math.round(now.avg_bounce_rate ?? 0)}%`, icon: 'arrow-out-up-square-half', trend: change(now.avg_bounce_rate ?? 0, before.avg_bounce_rate ?? 0) },
				{ label: __('Time on page'), value: duration(now.avg_time_on_page ?? 0), icon: 'clock', trend: change(now.avg_time_on_page ?? 0, before.avg_time_on_page ?? 0) },
			];
});
</script>

<template>
	<CardState v-if="overview.isLoading.value" state="loading" :rows="2" />
	<CardState v-else-if="overview.error.value" state="error" />
	<Notice v-else-if="data._error" tone="warning">{{ data._error }}</Notice>
	<div v-else>
		<StatRow :stats="stats" />
		<dl v-if="variant === 'engagement'" class="fd:grid fd:gap-2 fd:text-theme-sm">
			<div class="fd:flex fd:justify-between fd:gap-4">
				<dt class="fd:text-gray-500 fd:dark:text-gray-400">{{ __('Sessions') }}</dt>
				<dd class="fd:font-medium fd:text-gray-800 fd:dark:text-white/90">{{ compactNumber(data.total_sessions ?? 0) }}</dd>
			</div>
			<div class="fd:flex fd:justify-between fd:gap-4">
				<dt class="fd:text-gray-500 fd:dark:text-gray-400">{{ __('Pages per session') }}</dt>
				<dd class="fd:font-medium fd:text-gray-800 fd:dark:text-white/90">{{ (data.avg_pages_per_session ?? 0).toFixed(1) }}</dd>
			</div>
		</dl>
	</div>
</template>
