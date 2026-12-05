<script setup lang="ts">
import { __ } from '@/core/i18n';
import { isShown, type ExtensionField, type ExtensionFieldGroup, type FieldValues } from '@/shared/wp/objectFields';
import Checkbox from './Checkbox.vue';
import DatePicker from './DatePicker.vue';
import FormField from './FormField.vue';
import Input from './Input.vue';
import Link from './Link.vue';
import RadioGroup from './RadioGroup.vue';
import Select from './Select.vue';
import Textarea from './Textarea.vue';

/**
 * The fields other plugins add to the form of an object, drawn with the kit from what they
 * described (`Rest\ObjectFields`). The form that holds it saves them with `useExtensionFields`.
 *
 * A field of a type the kit has no control for is named, with a link to the classic screen.
 */
const values = defineModel<FieldValues>({ required: true });

defineProps<{
	groups: ExtensionFieldGroup[];
	/** Where a field the form does not draw is edited. */
	classicUrl?: string;
	/** Draw the fields in two columns where there is room. */
	columns?: boolean;
}>();

const INPUT_TYPES: Record<string, 'text' | 'email' | 'tel' | 'url' | 'number'> = { text: 'text', email: 'email', tel: 'tel', url: 'url', number: 'number', integer: 'number' };

const text = (field: ExtensionField): string => String(values.value[field.id] ?? '');

function set(field: ExtensionField, value: string | number | boolean): void {
	values.value = { ...values.value, [field.id]: typeof value === 'number' ? String(value) : value };
}
</script>

<template>
	<div v-if="groups.length" class="fd:flex fd:flex-col fd:gap-5" data-fd-component="extension-fields">
		<section v-for="group in groups" :key="group.id" class="fd:flex fd:flex-col fd:gap-4" :data-extension-group="group.id">
			<h4 v-if="group.title" class="fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ group.title }}</h4>
			<div :class="['fd:grid fd:gap-4', columns ? 'fd:sm:grid-cols-2' : '']">
				<template v-for="field in group.fields" :key="field.id">
					<div v-if="isShown(field, values)" :data-extension-field="field.id" :class="field.type === 'textarea' && columns ? 'fd:sm:col-span-2' : ''">
						<p v-if="!field.drawn" class="fd:text-theme-sm fd:text-ui-muted">
							<span class="fd:font-medium fd:text-ui-text">{{ field.label }}</span>
							— {{ __('edited on the classic screen.') }}
							<Link v-if="classicUrl" :href="classicUrl">{{ __('Open the classic screen') }}</Link>
						</p>
						<Checkbox v-else-if="field.type === 'checkbox'" :model-value="values[field.id] === true" :label="field.label" :description="field.description" :disabled="field.disabled" @update:model-value="set(field, $event)" />
						<FormField v-else :label="field.label" :hint="field.description" :group="field.type === 'radio'">
							<Textarea v-if="field.type === 'textarea'" :model-value="text(field)" :placeholder="field.placeholder" :disabled="field.disabled" :rows="3" @update:model-value="set(field, $event)" />
							<Select v-else-if="field.type === 'select'" :model-value="text(field)" :options="field.options" :placeholder="field.placeholder || undefined" :disabled="field.disabled" @update:model-value="set(field, $event)" />
							<RadioGroup v-else-if="field.type === 'radio'" :model-value="text(field)" :options="field.options" :disabled="field.disabled" @update:model-value="set(field, $event)" />
							<DatePicker v-else-if="field.type === 'date'" :model-value="text(field)" :disabled="field.disabled" @update:model-value="set(field, $event)" />
							<Input
								v-else
								:model-value="text(field)"
								:type="INPUT_TYPES[field.type] ?? 'text'"
								:placeholder="field.placeholder"
								:disabled="field.disabled"
								:min="field.attributes?.min"
								:max="field.attributes?.max"
								:step="field.attributes?.step ?? (field.type === 'integer' ? '1' : undefined)"
								autocomplete="off"
								@update:model-value="set(field, $event)"
							/>
						</FormField>
					</div>
				</template>
			</div>
		</section>
	</div>
</template>
