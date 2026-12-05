<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import Segmented from '@/ui/Segmented.vue';
import type { Settings } from '../schema';
import type { CustomRenderProps } from './types';

/** Where the admin menu sits: one of three layouts. */
const props = defineProps<CustomRenderProps>();
const emit = defineEmits<{ change: [patch: Settings] }>();

const layouts = computed(() => [
	{ value: 'sidebar', label: __('Sidebar') },
	{ value: 'top', label: __('Across the top') },
	{ value: 'minimal', label: __('Minimal') },
]);

const current = computed({
	get: () => String(props.settings[props.setting.id] || 'sidebar'),
	set: (value: string) => emit('change', { [props.setting.id]: value }),
});
</script>

<template>
	<Segmented v-model="current" :options="layouts" :label="props.setting.label" size="md" class="fd:max-w-full fd:relative fd:overflow-x-auto" />
</template>
