<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Select from '@/ui/Select.vue';
import { usePeriod } from './usePeriod';

/** The period of every report and what it is compared with, kept in the address. */

const { preset, compare, range, setPeriod } = usePeriod();

const presets = computed(() => [
	{ value: 'today', label: __('Today') },
	{ value: 'yesterday', label: __('Yesterday') },
	{ value: 'week', label: __('Week to date') },
	{ value: 'last_week', label: __('Last week') },
	{ value: 'month', label: __('Month to date') },
	{ value: 'last_month', label: __('Last month') },
	{ value: 'quarter', label: __('Quarter to date') },
	{ value: 'last_quarter', label: __('Last quarter') },
	{ value: 'year', label: __('Year to date') },
	{ value: 'last_year', label: __('Last year') },
	{ value: 'custom', label: __('Custom') },
]);

const compares = computed(() => [
	{ value: 'previous_period', label: __('Previous period') },
	{ value: 'previous_year', label: __('Previous year') },
]);
</script>

<template>
	<div class="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
		<FormField :label="__('Period')" class="w-full sm:w-48">
			<Select :model-value="preset" :options="presets" @update:model-value="setPeriod({ period: $event })" />
		</FormField>
		<template v-if="preset === 'custom'">
			<FormField :label="__('From')" class="w-full sm:w-40">
				<Input type="date" :model-value="range.from" :max="range.to" @update:model-value="setPeriod({ from: String($event) })" />
			</FormField>
			<FormField :label="__('To')" class="w-full sm:w-40">
				<Input type="date" :model-value="range.to" :min="range.from" @update:model-value="setPeriod({ to: String($event) })" />
			</FormField>
		</template>
		<FormField :label="__('Compare with')" class="w-full sm:w-48">
			<Select :model-value="compare" :options="compares" @update:model-value="setPeriod({ compare: $event })" />
		</FormField>
	</div>
</template>
