<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import FormField from '@/ui/FormField.vue';
import DateRangePicker from '@/ui/DateRangePicker.vue';
import type { DateRangePreset, DateRangeValue } from '@/ui/dates';
import Select from '@/ui/Select.vue';
import { presetRange, type PeriodPreset } from '@/shared/woo/reportPeriods';
import { usePeriod } from './usePeriod';

/** The period of every report and what it is compared with, kept in the address. */

const { preset, compare, range, setPeriod } = usePeriod();

const presets = computed<DateRangePreset[]>(() =>
	(
		[
			['today', __('Today')],
			['yesterday', __('Yesterday')],
			['week', __('Week to date')],
			['last_week', __('Last week')],
			['month', __('Month to date')],
			['last_month', __('Last month')],
			['quarter', __('Quarter to date')],
			['last_quarter', __('Last quarter')],
			['year', __('Year to date')],
			['last_year', __('Last year')],
		] satisfies [Exclude<PeriodPreset, 'custom'>, string][]
	).map(([value, label]) => ({ value, label, ...presetRange(value) })),
);

/** The address keeps the preset, not its days: "month to date" opened tomorrow is tomorrow's month to date. */
function choose(days: DateRangeValue, chosen: string): void {
	setPeriod(chosen ? { period: chosen } : { period: 'custom', ...days });
}

const compares = computed(() => [
	{ value: 'previous_period', label: __('Previous period') },
	{ value: 'previous_year', label: __('Previous year') },
]);
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-3 fd:sm:flex-row fd:sm:flex-wrap fd:sm:items-end">
		<FormField :label="__('Period')" class="fd:w-full fd:sm:w-96">
			<DateRangePicker :model-value="range" :presets="presets" :preset="preset === 'custom' ? '' : preset" @change="choose" />
		</FormField>
		<FormField :label="__('Compare with')" class="fd:w-full fd:sm:w-48">
			<Select :model-value="compare" :options="compares" @update:model-value="setPeriod({ compare: $event })" />
		</FormField>
	</div>
</template>
