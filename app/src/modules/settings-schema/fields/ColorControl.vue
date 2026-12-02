<script setup lang="ts">
import ColorPicker from '@/ui/ColorPicker.vue';
import type { SettingsField } from '@/shared/settings/schema';

/** A colour (e-mail template colours, extension accents). */

defineProps<{ field: SettingsField; modelValue: unknown }>();
const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>();
</script>

<template>
	<ColorPicker :model-value="String(modelValue || '#000000')" :disabled="field.disabled" @update:model-value="emit('update:modelValue', $event)" />
</template>
