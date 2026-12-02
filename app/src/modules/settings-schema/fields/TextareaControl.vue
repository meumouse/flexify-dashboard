<script setup lang="ts">
import Textarea from '@/ui/Textarea.vue';
import type { SettingsField } from '@/shared/woo/settings';

/** Long text settings (privacy texts, footers). */

defineProps<{ field: SettingsField; modelValue: unknown }>();
const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>();
</script>

<template>
	<Textarea :model-value="String(modelValue ?? '')" :placeholder="field.placeholder" :disabled="field.disabled" @update:model-value="emit('update:modelValue', $event)" />
</template>
