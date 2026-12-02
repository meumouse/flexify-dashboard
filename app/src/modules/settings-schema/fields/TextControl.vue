<script setup lang="ts">
import { computed } from 'vue';
import Input from '@/ui/Input.vue';
import type { SettingsField } from '@/shared/settings/schema';

/** Text-like settings: text, e-mail, URL, phone, password, numbers, dates and times. */

const props = defineProps<{ field: SettingsField; modelValue: unknown }>();
const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>();

const TYPES = { integer: 'number', number: 'number', email: 'email', url: 'url', tel: 'tel', password: 'password', date: 'date', time: 'time', 'datetime-local': 'datetime-local' } as const;

const type = computed(() => TYPES[props.field.type as keyof typeof TYPES] ?? 'text');
const attribute = (name: string) => {
	const value = props.field.customAttributes?.[name];

	return typeof value === 'number' || typeof value === 'string' ? value : undefined;
};
</script>

<template>
	<Input
		:model-value="modelValue === null || modelValue === undefined ? '' : String(modelValue)"
		:type="type"
		:placeholder="field.placeholder"
		:disabled="field.disabled"
		:min="attribute('min')"
		:max="attribute('max')"
		:step="attribute('step')"
		:inputmode="field.type === 'integer' ? 'numeric' : undefined"
		:autocomplete="type === 'password' ? 'new-password' : undefined"
		@update:model-value="emit('update:modelValue', String($event))"
	/>
</template>
