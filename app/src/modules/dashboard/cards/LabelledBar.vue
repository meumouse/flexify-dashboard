<script setup lang="ts">
import Progress from '@/ui/Progress.vue';

/**
 * A bar with what it measures and how much written above it: memory use, a page's share of the
 * views. The kit's Progress names itself for assistive technology only; on a card the words are part
 * of what the bar says.
 */
withDefaults(
	defineProps<{
		/** 0–100. */
		value: number;
		label: string;
		/** Text on the right, e.g. "72%" or "1.2k". */
		display: string;
		tone?: 'primary' | 'success' | 'warning' | 'danger';
	}>(),
	{ tone: 'primary' },
);
</script>

<template>
	<div>
		<div class="mb-1 flex items-center justify-between gap-3 text-theme-sm">
			<span class="min-w-0 truncate text-gray-700 dark:text-gray-300" :title="label">{{ label }}</span>
			<span class="shrink-0 font-medium text-gray-800 dark:text-white/90">{{ display }}</span>
		</div>
		<Progress :value="value" :label="label" :tone="tone" />
	</div>
</template>
