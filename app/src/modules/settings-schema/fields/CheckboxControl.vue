<script setup lang="ts">
import { htmlToText } from '@/core/html';
import Checkbox from '@/ui/Checkbox.vue';
import type { SettingsField } from '@/shared/settings/schema';

/** An on/off setting, with its own label and description beside the box, as WooCommerce lays them out. */

defineProps<{ field: SettingsField; modelValue: unknown }>();
const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>();
</script>

<template>
	<Checkbox
		:model-value="modelValue === true"
		:label="htmlToText(field.label)"
		:description="htmlToText(field.description ?? '')"
		:disabled="field.disabled"
		@update:model-value="emit('update:modelValue', $event)"
	/>
</template>
