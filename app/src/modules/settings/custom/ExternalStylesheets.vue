<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Textarea from '@/ui/Textarea.vue';
import { linesToList, type Settings } from '../schema';
import type { CustomRenderProps } from './types';

/**
 * One stylesheet address per line, which is how a person types a list of them. The text is kept as
 * typed (an empty line is where the next address goes) and the setting gets the clean list.
 */
const props = defineProps<CustomRenderProps>();
const emit = defineEmits<{ change: [patch: Settings] }>();

const stored = computed(() => {
	const value = props.settings[props.setting.id];

	return Array.isArray(value) ? value.map(String) : linesToList(String(value ?? ''));
});

const text = ref(stored.value.join('\n'));

// A discard or a reset replaces what is typed.
watch(stored, (list) => {
	if (JSON.stringify(list) !== JSON.stringify(linesToList(text.value))) {
		text.value = list.join('\n');
	}
});

function onInput(value: string): void {
	text.value = value;
	emit('change', { [props.setting.id]: linesToList(value) });
}
</script>

<template>
	<Textarea :model-value="text" :rows="4" monospace placeholder="https://example.com/style.css" spellcheck="false" :aria-label="props.setting.label" @update:model-value="onInput" />
</template>
