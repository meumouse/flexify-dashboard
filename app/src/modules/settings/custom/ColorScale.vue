<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import { generateColorScheme } from '@/shared/settings/generateColorScheme.js';
import Button from '@/ui/Button.vue';
import ColorPicker from '@/ui/ColorPicker.vue';
import FormField from '@/ui/FormField.vue';
import type { Settings } from '../schema';
import type { CustomRenderProps } from './types';

/**
 * One colour, with the scale the plugin builds from it shown underneath. The scale is what the
 * theme and the login screen read (`{ step, color }` pairs), so it is rebuilt with every change.
 */
const props = defineProps<CustomRenderProps>();
const emit = defineEmits<{ change: [patch: Settings] }>();

const options = computed(() => (props.setting.componentProps ?? {}) as { colorKey?: string; scaleKey?: string });
const colorKey = computed(() => options.value.colorKey ?? props.setting.id);
const scaleKey = computed(() => options.value.scaleKey ?? `${props.setting.id}_scale`);
const base = computed(() => String(props.settings[colorKey.value] || '#008aff'));

const scale = computed(() => {
	const stored = props.settings[scaleKey.value];

	return Array.isArray(stored) ? (stored as { step?: string | number; color?: string }[]).filter((entry) => entry?.color) : [];
});

function build(value: string): void {
	// Half-typed colours are kept as typed; the scale only follows a complete one.
	const complete = /^#[0-9a-f]{6}$/i.test(value);

	emit('change', complete ? { [colorKey.value]: value, [scaleKey.value]: generateColorScheme(value) } : { [colorKey.value]: value });
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-3">
		<div class="fd:flex fd:flex-wrap fd:items-end fd:gap-2">
			<!-- The row already shows the setting's name; the field says what it takes. -->
			<FormField :label="__('Hex value')">
				<ColorPicker :model-value="base" @update:model-value="build" />
			</FormField>
			<Button variant="ghost" size="sm" icon="refresh-cw" @click="build(base)">{{ __('Rebuild the scale') }}</Button>
		</div>

		<ul v-if="scale.length" class="fd:flex fd:flex-wrap fd:gap-1" :aria-label="__('Colour scale')">
			<li v-for="entry in scale" :key="String(entry.step)" class="fd:flex fd:flex-col fd:items-center fd:gap-1">
				<span class="fd:size-8 fd:rounded-lg fd:border fd:border-ui-border" :style="{ background: entry.color }" :title="`${entry.step}: ${entry.color}`" />
				<span class="fd:text-theme-2xs fd:text-ui-muted">{{ entry.step }}</span>
			</li>
		</ul>
	</div>
</template>
