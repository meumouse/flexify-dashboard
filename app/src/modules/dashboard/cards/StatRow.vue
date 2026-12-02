<script setup lang="ts">
import TrendBadge from '@/ui/TrendBadge.vue';
import Icon from '@/ui/icons/Icon.vue';

/** One figure a card opens with. */
export type Stat = {
	label: string;
	value: string;
	/** Boxicons name, drawn in a rounded square above the label, as TailAdmin does. */
	icon?: string;
	/** Percentage change, e.g. 11.01 or -9.05. */
	trend?: number | null;
};

/**
 * The figures a card opens with, each read top to bottom — icon, what it is, how much — the shape the
 * design system uses wherever a number is shown. The column counts are written out because Tailwind
 * reads the source to decide which classes to generate and never sees a class built from a length.
 */
defineProps<{ stats: Stat[] }>();
</script>

<template>
	<div :class="['mb-5 grid gap-4', stats.length >= 4 ? 'grid-cols-2 @lg:grid-cols-4' : stats.length === 3 ? 'grid-cols-3' : 'grid-cols-2']">
		<div v-for="stat in stats" :key="stat.label" class="min-w-0">
			<span v-if="stat.icon" class="mb-3 flex size-10 items-center justify-center rounded-xl bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-white/90">
				<Icon :icon="stat.icon" :size="20" />
			</span>
			<p class="truncate text-theme-sm text-gray-500 dark:text-gray-400">{{ stat.label }}</p>
			<p class="mt-1 flex flex-wrap items-center gap-2">
				<span class="truncate text-title-xs font-bold text-gray-800 dark:text-white/90">{{ stat.value }}</span>
				<TrendBadge v-if="stat.trend !== null && stat.trend !== undefined" :value="stat.trend" />
			</p>
		</div>
	</div>
</template>
