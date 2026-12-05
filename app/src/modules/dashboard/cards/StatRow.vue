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
	<div :class="['fd:mb-5 fd:grid fd:gap-4', stats.length >= 4 ? 'fd:grid-cols-2 fd:@lg:grid-cols-4' : stats.length === 3 ? 'fd:grid-cols-3' : 'fd:grid-cols-2']">
		<div v-for="stat in stats" :key="stat.label" class="fd:min-w-0">
			<span v-if="stat.icon" class="fd:mb-3 fd:flex fd:size-10 fd:items-center fd:justify-center fd:rounded-xl fd:bg-gray-100 fd:text-gray-800 fd:dark:bg-gray-800 fd:dark:text-white/90">
				<Icon :icon="stat.icon" :size="20" />
			</span>
			<p class="fd:truncate fd:text-theme-sm fd:text-gray-500 fd:dark:text-gray-400">{{ stat.label }}</p>
			<p class="fd:mt-1 fd:flex fd:flex-wrap fd:items-center fd:gap-2">
				<span class="fd:truncate fd:text-title-xs fd:font-bold fd:text-gray-800 fd:dark:text-white/90">{{ stat.value }}</span>
				<TrendBadge v-if="stat.trend !== null && stat.trend !== undefined" :value="stat.trend" />
			</p>
		</div>
	</div>
</template>
