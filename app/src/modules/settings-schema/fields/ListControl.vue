<script setup lang="ts">
import { computed } from 'vue';
import { htmlToText } from '@/core/html';
import EntityPicker from '@/ui/EntityPicker.vue';
import type { SettingsField } from '@/shared/settings/schema';

/** Several choices from a long list (countries a store sells to). */

const props = defineProps<{ field: SettingsField; modelValue: unknown }>();
const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>();

const options = computed(() => (props.field.options ?? []).map((option) => ({ value: String(option.value), label: htmlToText(option.label) })));
const chosen = computed(() => (Array.isArray(props.modelValue) ? props.modelValue.map(String) : []));
</script>

<template>
	<EntityPicker :model-value="chosen" :options="options" :placeholder="field.placeholder" :disabled="field.disabled" @update:model-value="emit('update:modelValue', $event)" />
</template>
