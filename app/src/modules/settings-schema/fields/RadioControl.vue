<script setup lang="ts">
import { computed } from 'vue';
import { htmlToText } from '@/core/html';
import RadioGroup from '@/ui/RadioGroup.vue';
import type { SettingsField } from '@/shared/settings/schema';

/** One of a few choices, all in view; a choice may come with a picture (`image_choice`). */

const props = defineProps<{ field: SettingsField; modelValue: unknown }>();
const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>();

const options = computed(() => (props.field.options ?? []).map((option) => ({ value: String(option.value), label: htmlToText(option.label), image: option.image })));
</script>

<template>
	<RadioGroup :model-value="String(modelValue ?? '')" :options="options" :disabled="field.disabled" @update:model-value="emit('update:modelValue', $event)" />
</template>
