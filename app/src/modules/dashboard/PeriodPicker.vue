<script setup lang="ts">
import { computed } from 'vue';
import { __, sprintf } from '@/core/i18n';
import DateRangePicker from '@/ui/DateRangePicker.vue';
import type { DateRangePreset, DateRangeValue } from '@/ui/dates';
import { isoDate, parseDay } from './cards/shared';

/**
 * The period the dashboard reports on: one of the common spans in one tap, or any pair of days.
 */
const range = defineModel<[Date, Date]>({ required: true });

const today = isoDate(new Date());

const presets = computed<DateRangePreset[]>(() => {
	const now = new Date();
	const daysAgo = (days: number) => isoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));
	const lastDays = (days: number) => ({ value: String(days), label: sprintf(__('Last %s days'), String(days)), from: daysAgo(days - 1), to: today });

	return [
		lastDays(7),
		lastDays(30),
		lastDays(90),
		{ value: 'month', label: __('This month'), from: isoDate(new Date(now.getFullYear(), now.getMonth(), 1)), to: today },
		{ value: 'last_month', label: __('Last month'), from: isoDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: isoDate(new Date(now.getFullYear(), now.getMonth(), 0)) },
	];
});

const value = computed<DateRangeValue>({
	get: () => ({ from: isoDate(range.value[0]), to: isoDate(range.value[1]) }),
	set: ({ from, to }) => {
		const start = parseDay(from);
		const end = parseDay(to);

		if (start && end) {
			range.value = [start, end];
		}
	},
});
</script>

<template>
	<div class="fd:w-full fd:sm:w-auto">
		<DateRangePicker v-model="value" :presets="presets" :max="today" align="end" :aria-label="__('Period')" />
	</div>
</template>
