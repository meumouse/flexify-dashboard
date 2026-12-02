<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import Input from '@/ui/Input.vue';

/**
 * A search box that reports what was typed once the typing pauses, so a list does not send a request
 * per keystroke. Enter reports at once.
 */
const props = withDefaults(
	defineProps<{
		modelValue: string;
		/** Accessible name and placeholder. */
		label: string;
		placeholder?: string;
		/** Milliseconds of pause before reporting. */
		delay?: number;
		disabled?: boolean;
	}>(),
	{ placeholder: undefined, delay: 300, disabled: false },
);

const emit = defineEmits<{ 'update:modelValue': [value: string] }>();

const text = ref(props.modelValue);
let timer: number | undefined;

watch(
	() => props.modelValue,
	(value) => {
		if (value !== text.value) {
			text.value = value;
		}
	},
);

function report(): void {
	window.clearTimeout(timer);

	if (text.value !== props.modelValue) {
		emit('update:modelValue', text.value);
	}
}

watch(text, () => {
	window.clearTimeout(timer);
	timer = window.setTimeout(report, props.delay);
});

onBeforeUnmount(() => window.clearTimeout(timer));
</script>

<template>
	<Input
		:model-value="text"
		type="search"
		icon="search"
		enterkeyhint="search"
		:aria-label="label"
		:placeholder="placeholder ?? label"
		:disabled="disabled"
		@update:model-value="text = String($event)"
		@keydown.enter.prevent="report"
	/>
</template>
