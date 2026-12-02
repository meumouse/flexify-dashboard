<script setup lang="ts">
import Textarea from '@/ui/Textarea.vue';
import type { Settings } from '../schema';
import type { CustomRenderProps } from './types';

/** CSS typed by hand: a monospace box that does not autocorrect. */
const props = defineProps<CustomRenderProps>();
const emit = defineEmits<{ change: [patch: Settings] }>();
</script>

<template>
	<Textarea
		:model-value="String(props.settings[props.setting.id] ?? '')"
		:rows="12"
		monospace
		spellcheck="false"
		:aria-label="props.setting.label"
		@update:model-value="(value: string) => emit('change', { [props.setting.id]: value })"
	/>
</template>
