<script setup lang="ts">
import { computed } from 'vue';
import { htmlToText } from '@/core/html';
import Select from '@/ui/Select.vue';
import type { SettingsField } from '@/shared/settings/schema';

/** One of many choices: pages, countries, units. */

const props = defineProps<{ field: SettingsField; modelValue: unknown }>();
const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>();

const options = computed(() => (props.field.options ?? []).map((option) => ({ value: String(option.value), label: htmlToText(option.label) })));
</script>

<template>
	<Select :model-value="String(modelValue ?? '')" :options="options" :placeholder="field.placeholder" :disabled="field.disabled" @update:model-value="emit('update:modelValue', $event)" />
</template>
