<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import Input from '@/ui/Input.vue';
import Select from '@/ui/Select.vue';
import { relativeDate, type SettingsField } from '@/shared/settings/schema';

/**
 * A period ("after 6 months"): how long WooCommerce waits before trashing or anonymising data. An
 * empty number turns it off, as on the classic screen.
 */

const props = defineProps<{ field: SettingsField; modelValue: unknown }>();
const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>();

const value = computed(() => relativeDate(props.modelValue));
const units = [
	{ value: 'days', label: __('Days') },
	{ value: 'weeks', label: __('Weeks') },
	{ value: 'months', label: __('Months') },
	{ value: 'years', label: __('Years') },
];

function update(patch: Partial<{ number: string; unit: string }>): void {
	emit('update:modelValue', { ...value.value, ...patch });
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-2 fd:sm:flex-row">
		<Input
			:model-value="value.number"
			type="number"
			min="0"
			step="1"
			inputmode="numeric"
			:placeholder="field.placeholder ?? __('N/A')"
			:disabled="field.disabled"
			class="fd:w-full fd:sm:w-32"
			@update:model-value="update({ number: String($event) })"
		/>
		<Select
			:model-value="value.unit"
			:options="units"
			:aria-label="__('Unit of time')"
			:disabled="field.disabled"
			class="fd:w-full fd:sm:w-40"
			@update:model-value="update({ unit: $event })"
		/>
	</div>
</template>
