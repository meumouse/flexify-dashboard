<script setup lang="ts">
import DatePicker from '@/ui/DatePicker.vue';
import type { SettingsField } from '@/shared/settings/schema';

/** A day, or a day and a time (`datetime-local`), picked on the kit's calendar. */

const props = defineProps<{ field: SettingsField; modelValue: unknown }>();
const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>();

const bound = (name: 'min' | 'max') => {
	const value = props.field.customAttributes?.[name];

	return typeof value === 'string' ? value.slice(0, 10) : undefined;
};
</script>

<template>
	<DatePicker
		:model-value="typeof modelValue === 'string' ? modelValue : ''"
		:time="field.type === 'datetime-local'"
		:disabled="field.disabled"
		:min="bound('min')"
		:max="bound('max')"
		@update:model-value="emit('update:modelValue', $event)"
	/>
</template>
