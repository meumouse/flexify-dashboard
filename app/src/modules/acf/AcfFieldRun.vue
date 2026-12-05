<script setup lang="ts">
import { computed } from 'vue';
import FormField from '@/ui/FormField.vue';
import AcfField from './AcfField.vue';
import AcfFields from './AcfFields.vue';
import { isShown } from './conditionalLogic';
import type { AcfField as Field, AcfValue, AcfValues } from './types';

/**
 * A run of fields laid out on a grid: each takes the share of the row its width asks for, and one
 * hidden by its conditional logic takes none. A group field is a fieldset with a form of its own
 * inside.
 */

const model = defineModel<AcfValues>({ required: true });

const props = defineProps<{
	fields: Field[];
	/** Messages by field key, from the route that refused the values. */
	errors: Record<string, string>;
	/** What a field holds, by key: this list's values first, then the ones around it. */
	lookup: (key: string) => AcfValue | undefined;
}>();

const shown = computed(() => props.fields.filter((field) => field.drawn && isShown(field, props.lookup)));

/** Columns of a twelve-column row, from ACF's width in percent. Written out: the build reads class names as text. */
function span(width: number): string {
	if (width <= 0 || width > 80) {
		return 'fd:@lg:col-span-12';
	}

	if (width <= 29) {
		return 'fd:@lg:col-span-3';
	}

	if (width <= 40) {
		return 'fd:@lg:col-span-4';
	}

	if (width <= 55) {
		return 'fd:@lg:col-span-6';
	}

	return width <= 70 ? 'fd:@lg:col-span-8' : 'fd:@lg:col-span-9';
}

function set(key: string, value: AcfValue): void {
	model.value = { ...model.value, [key]: value };
}

const valuesOf = (key: string): AcfValues => {
	const value = model.value[key];

	return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {};
};
</script>

<template>
	<!-- The columns follow the width of the form, not of the window: the same form sits in a dialog and in a page. -->
	<div class="fd:@container">
		<div class="fd:grid fd:grid-cols-1 fd:gap-4 fd:@lg:grid-cols-12">
			<div v-for="field in shown" :key="field.key" :class="['fd:min-w-0', span(field.width)]">
				<FormField v-if="field.type === 'group'" group :label="field.label" :required="field.required" :data-acf-field="field.name">
					<div class="fd:rounded-xl fd:border fd:border-ui-border fd:p-4">
						<AcfFields :model-value="valuesOf(field.key)" :fields="field.sub_fields ?? []" :errors="errors" :outer="lookup" @update:model-value="set(field.key, $event)" />
					</div>
				</FormField>
				<AcfField v-else :model-value="model[field.key]" :field="field" :error="errors[field.key]" @update:model-value="set(field.key, $event)" />
			</div>
		</div>
	</div>
</template>
