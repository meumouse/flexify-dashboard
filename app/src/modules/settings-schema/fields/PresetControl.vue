<script setup lang="ts">
import { computed, ref } from 'vue';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import type { SettingsField } from '@/shared/settings/schema';
import Button from '@/ui/Button.vue';
import Input from '@/ui/Input.vue';
import Select from '@/ui/Select.vue';

/**
 * A value chosen from ready-made ones or typed (a date format, a permalink structure): the presets by
 * what they print, and "Custom" for anything else. `customAttributes.tags` lists pieces a custom value
 * is built from (`%postname%`), offered as buttons that add them to the end.
 */

const props = defineProps<{ field: SettingsField; modelValue: unknown }>();
const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>();

const CUSTOM = '__custom__';

const value = computed(() => String(props.modelValue ?? ''));
const presets = computed(() => (props.field.options ?? []).map((option) => ({ value: String(option.value), label: `${option.label} — ${option.value}` })));
const isPreset = computed(() => presets.value.some((preset) => preset.value === value.value));

// "Custom" stays chosen while the typed value happens to equal a preset.
const custom = ref(!isPreset.value);

const options = computed(() => [...presets.value, { value: CUSTOM, label: __('Custom') }]);

const tags = computed(() => {
	const list = props.field.customAttributes?.tags;

	return Array.isArray(list) ? list.map(String) : [];
});

function choose(choice: string): void {
	custom.value = choice === CUSTOM;

	if (!custom.value) {
		emit('update:modelValue', choice);
	}
}

/** Add a tag to the end, with the slash that separates it from what is there. */
function addTag(tag: string): void {
	const current = value.value.replace(/\/+$/, '');

	emit('update:modelValue', `${current}/${tag}/`);
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-2">
		<div class="fd:flex fd:flex-col fd:gap-2 fd:sm:flex-row">
			<div class="fd:w-full fd:sm:w-auto fd:sm:min-w-64">
				<Select :model-value="custom ? CUSTOM : value" :options="options" :disabled="field.disabled" :searchable="false" :aria-label="htmlToText(field.label)" @update:model-value="choose" />
			</div>
			<div v-if="custom" class="fd:w-full fd:sm:w-auto fd:sm:min-w-64">
				<Input :model-value="value" :aria-label="__('Custom value')" :disabled="field.disabled" @update:model-value="emit('update:modelValue', String($event))" />
			</div>
		</div>
		<div v-if="custom && tags.length" class="fd:flex fd:flex-wrap fd:gap-2" data-testid="preset-tags">
			<Button v-for="tag in tags" :key="tag" variant="outline" size="sm" :disabled="field.disabled || value.includes(tag)" @click="addTag(tag)">{{ tag }}</Button>
		</div>
	</div>
</template>
