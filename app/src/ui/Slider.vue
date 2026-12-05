<script setup lang="ts">
import { computed } from 'vue';
import { useFieldContext } from './form';

/**
 * A value in a range: the native range input, styled once here.
 *
 * Inside a FormField it takes the field's label, hint and error; alone, pass `ariaLabel`. The current
 * value is shown next to the track (`format` turns it into text, e.g. a percentage), since a range
 * input alone does not say what it is set to.
 */
const model = defineModel<number>({ default: 0 });

const props = withDefaults(
	defineProps<{
		min?: number;
		max?: number;
		step?: number;
		disabled?: boolean;
		/** Accessible name when the slider is not inside a FormField. */
		ariaLabel?: string;
		/** Text of the value shown next to the track. */
		format?: (value: number) => string;
	}>(),
	{ min: 0, max: 100, step: 1, disabled: false, ariaLabel: undefined, format: (value: number) => String(value) },
);

const field = useFieldContext();

/** How far along the track the value is, for the filled part. */
const fill = computed(() => `${((model.value - props.min) / (props.max - props.min || 1)) * 100}%`);
</script>

<template>
	<div class="fd:flex fd:items-center fd:gap-3" data-fd-component="slider">
		<input
			:id="field?.id"
			v-model.number="model"
			type="range"
			:min="min"
			:max="max"
			:step="step"
			:disabled="disabled"
			:aria-label="field ? undefined : ariaLabel"
			:aria-describedby="field?.describedBy.value"
			:aria-valuetext="format(model)"
			:style="{ '--fd-slider-fill': fill }"
			class="fd-slider fd:h-6 fd:min-w-0 fd:flex-1 fd:cursor-pointer fd:appearance-none fd:bg-transparent fd:disabled:cursor-not-allowed fd:disabled:opacity-50"
		/>
		<output :for="field?.id" class="fd:min-w-12 fd:text-right fd:text-theme-sm fd:text-ui-text fd:tabular-nums">{{ format(model) }}</output>
	</div>
</template>

