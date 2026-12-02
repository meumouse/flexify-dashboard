<script setup lang="ts">
import { ref, useId, watch } from 'vue';
import Input from '@/ui/Input.vue';
import { debounce } from '@/core/tasks';

/**
 * The search box of a list: it shows what is typed at once and tells the list after a pause, so a
 * word is one request and not one per letter.
 */
const props = withDefaults(
	defineProps<{
		/** The search the list runs now. */
		modelValue: string;
		/** Accessible name, also the placeholder. */
		label: string;
		/** Milliseconds of quiet before the list is told; 0 tells it at once (a list filtered in memory). */
		delay?: number;
	}>(),
	{ delay: 300 },
);

const emit = defineEmits<{ 'update:modelValue': [value: string] }>();

// Its own id, also inside a FormField: the field's id belongs to the control the label names.
const id = `fd-search-${useId()}`;
const text = ref(props.modelValue);
const publish = debounce((value: string) => emit('update:modelValue', value), props.delay);

// A search changed from outside (filters cleared) replaces what is typed.
watch(
	() => props.modelValue,
	(value) => {
		if (value !== text.value) {
			text.value = value;
		}
	},
);

function onInput(value: string | number): void {
	text.value = String(value);

	if (props.delay === 0) {
		emit('update:modelValue', text.value);
	} else {
		publish(text.value);
	}
}
</script>

<template>
	<!-- Never autofilled: a password manager takes the field before a secret for a user name and writes one in it. -->
	<Input :id="id" :model-value="text" type="search" icon="search" :placeholder="label" :aria-label="label" autocomplete="off" enterkeyhint="search" @update:model-value="onInput" />
</template>
