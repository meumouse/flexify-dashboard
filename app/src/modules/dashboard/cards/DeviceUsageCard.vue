<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import Notice from '@/ui/Notice.vue';
import Icon from '@/ui/icons/Icon.vue';
import CardState from './CardState.vue';
import LabelledBar from './LabelledBar.vue';
import { groupRows, toRows, useStats } from './analytics';

/** The share of visits per kind of device in the period. */
const props = defineProps<{ dateRange?: [Date, Date] }>();

const ICONS: Record<string, string> = { desktop: 'desktop', mobile: 'mobile', tablet: 'tablet' };
const NAMES: Record<string, string> = { desktop: __('Desktop'), mobile: __('Mobile'), tablet: __('Tablet') };

const devices = useStats<unknown>('devices', () => props.dateRange);
const providerError = computed(() => (devices.data.value as { _error?: string } | undefined)?._error);
const rows = computed(() => groupRows(toRows(devices.data.value), (row) => row.device_type ?? 'unknown', 5));
const total = computed(() => rows.value.reduce((sum, row) => sum + row.views, 0) || 1);
</script>

<template>
	<CardState v-if="devices.isLoading.value" state="loading" />
	<CardState v-else-if="devices.error.value" state="error" />
	<Notice v-else-if="providerError" tone="warning">{{ providerError }}</Notice>
	<CardState v-else-if="!rows.length" state="empty" icon="desktop" :message="__('No visits in this period.')" />
	<ul v-else class="fd:grid fd:gap-3">
		<li v-for="row in rows" :key="row.key" class="fd:flex fd:items-center fd:gap-3">
			<span class="fd:flex fd:size-9 fd:shrink-0 fd:items-center fd:justify-center fd:rounded-lg fd:bg-gray-100 fd:text-gray-500 fd:dark:bg-gray-800 fd:dark:text-gray-400">
				<Icon :icon="ICONS[row.key] ?? 'desktop'" :size="18" />
			</span>
			<LabelledBar class="fd:min-w-0 fd:flex-1" :value="Math.round((row.views / total) * 100)" :label="NAMES[row.key] ?? row.key" :display="`${Math.round((row.views / total) * 100)}%`" />
		</li>
	</ul>
</template>
