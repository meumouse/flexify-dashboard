<script setup lang="ts">
import { computed, ref } from 'vue';
import { __, sprintf } from '@/core/i18n';
import IconButton from './IconButton.vue';
import Select, { type SelectOption } from './Select.vue';

/**
 * Choose several items from a list: the chosen ones as removable chips, and a searchable `Select`
 * that adds one more. For lists too long for checkboxes — countries, pages, products.
 *
 * Inside a `FormField`, the select takes the field's label; the chips are a list named after it.
 */

/** The values chosen, in the order they were added. */
const model = defineModel<string[]>({ default: () => [] });

const props = withDefaults(
	defineProps<{
		/** Every item that can be chosen. */
		options: SelectOption[];
		/** Text of the select while nothing is being added ("Add a country…"). */
		placeholder?: string;
		disabled?: boolean;
		/** Accessible name when there is no `FormField` around it. */
		ariaLabel?: string;
	}>(),
	{ placeholder: undefined, disabled: false, ariaLabel: undefined },
);

const adding = ref('');
const labels = computed(() => new Map(props.options.map((option) => [option.value, option.label])));
const available = computed(() => props.options.filter((option) => !model.value.includes(option.value)));

function add(value: string): void {
	if (value && !model.value.includes(value)) {
		model.value = [...model.value, value];
	}

	// Back to the placeholder, ready for the next one.
	adding.value = '';
}

function remove(value: string): void {
	model.value = model.value.filter((item) => item !== value);
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-2" data-fd-component="entity-picker">
		<ul v-if="model.length" class="fd:flex fd:flex-wrap fd:gap-1.5" :aria-label="ariaLabel ?? __('Chosen items')">
			<li
				v-for="value in model"
				:key="value"
				class="fd:inline-flex fd:max-w-full fd:items-center fd:gap-1 fd:rounded-lg fd:border fd:border-(--fd-ui-input-border) fd:bg-(--fd-ui-card-bg) fd:ps-2.5 fd:text-theme-sm fd:text-ui-text"
			>
				<span class="fd:truncate">{{ labels.get(value) ?? value }}</span>
				<IconButton
					icon="x"
					size="sm"
					variant="ghost"
					:disabled="disabled"
					:label="sprintf(__('Remove %s'), labels.get(value) ?? value)"
					@click="remove(value)"
				/>
			</li>
		</ul>
		<Select
			:model-value="adding"
			:options="available"
			:placeholder="placeholder ?? __('Add…')"
			:disabled="disabled"
			:aria-label="ariaLabel"
			searchable
			@update:model-value="add"
		/>
	</div>
</template>
