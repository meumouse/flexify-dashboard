<script setup lang="ts">
import { computed } from 'vue';
import Notice from '@/ui/Notice.vue';
import CardState from './CardState.vue';
import LabelledBar from './LabelledBar.vue';
import { groupRows, toRows, useStats, type StatsRow } from './analytics';
import { compactNumber } from './shared';

/**
 * A ranked list of one analytics dimension — pages, countries, referrers — with each row's share as
 * a bar. The top pages, countries and referrers cards are this card with another dimension.
 */
const props = defineProps<{
	dateRange?: [Date, Date];
	/** `stat_type` of the stats route. */
	statType: 'pages' | 'geo' | 'referrers';
	icon: string;
	emptyMessage: string;
}>();

const KEYS: Record<string, (row: StatsRow) => string> = {
	pages: (row) => row.page_url ?? '',
	geo: (row) => row.country_code ?? '',
	referrers: (row) => row.referrer_domain || row.referrer || '',
};

const stats = useStats<unknown>(props.statType, () => props.dateRange);
const providerError = computed(() => (stats.data.value as { _error?: string } | undefined)?._error);
const rows = computed(() => groupRows(toRows(stats.data.value), KEYS[props.statType]!));
const max = computed(() => Math.max(...rows.value.map((row) => row.views), 1));
</script>

<template>
	<CardState v-if="stats.isLoading.value" state="loading" />
	<CardState v-else-if="stats.error.value" state="error" />
	<Notice v-else-if="providerError" tone="warning">{{ providerError }}</Notice>
	<CardState v-else-if="!rows.length" state="empty" :icon="icon" :message="emptyMessage" />
	<ul v-else class="fd:grid fd:gap-3">
		<li v-for="row in rows" :key="row.key">
			<LabelledBar :value="Math.round((row.views / max) * 100)" :label="row.label" :display="compactNumber(row.views)" />
		</li>
	</ul>
</template>
