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
		<div class="fd:mb-1 fd:flex fd:items-center fd:justify-between fd:gap-3 fd:text-theme-sm">
			<span class="fd:min-w-0 fd:truncate fd:text-gray-700 fd:dark:text-gray-300" :title="label">{{ label }}</span>
			<span class="fd:shrink-0 fd:font-medium fd:text-gray-800 fd:dark:text-white/90">{{ display }}</span>
		</div>
		<Progress :value="value" :label="label" :tone="tone" />
	</div>
</template>
