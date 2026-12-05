<script setup lang="ts">
import { computed } from 'vue';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import FormField from '@/ui/FormField.vue';
import Link from '@/ui/Link.vue';
import type { SettingsField } from '@/shared/settings/schema';
import { settingsControl } from './fields/registry';

/**
 * One setting: its control from the registry inside a `FormField`, or, for a type the panel has no
 * control for, its name and a way to the classic screen — the setting is never silently lost.
 */

const props = defineProps<{
	field: SettingsField;
	modelValue: unknown;
	classicUrl: string;
	/** What the server said about the value sent, shown under the control. */
	error?: string;
}>();
const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>();

const control = computed(() => (props.field.drawn ? settingsControl(props.field.type) : undefined));
const label = computed(() => htmlToText(props.field.label));
const hint = computed(() => htmlToText(props.field.description ?? ''));
</script>

<template>
	<div v-if="!control" class="fd:flex fd:flex-col fd:gap-1.5" :data-setting="field.id">
		<p class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ label }}</p>
		<p class="fd:text-theme-xs fd:text-ui-muted">
			{{ __('This setting is edited on the classic screen.') }}
			<Link :href="classicUrl">{{ __('Open the classic screen') }}</Link>
		</p>
	</div>
	<div v-else-if="control.ownsLabel" :data-setting="field.id">
		<component :is="control.component" :field="field" :model-value="modelValue" @update:model-value="emit('update:modelValue', $event)" />
	</div>
	<FormField v-else :label="label" :hint="hint" :error="error" :group="control.group" :data-setting="field.id">
		<component :is="control.component" :field="field" :model-value="modelValue" @update:model-value="emit('update:modelValue', $event)" />
	</FormField>
</template>
