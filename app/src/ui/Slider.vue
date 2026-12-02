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
	<div class="flex items-center gap-3" data-fd-component="slider">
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
			class="fd-slider h-6 min-w-0 flex-1 cursor-pointer appearance-none bg-transparent disabled:cursor-not-allowed disabled:opacity-50"
		/>
		<output :for="field?.id" class="min-w-12 text-right text-theme-sm text-ui-text tabular-nums">{{ format(model) }}</output>
	</div>
</template>

<style>
/*
 * The track and thumb are pseudo-elements, which utilities cannot reach. The filled part of the track
 * is a gradient driven by --fd-slider-fill, since only Firefox has a pseudo-element for it.
 */
.fd-slider::-webkit-slider-runnable-track {
	height: 0.375rem;
	border-radius: 9999px;
	background: linear-gradient(to right, var(--fd-ui-color-primary) var(--fd-slider-fill), var(--fd-ui-color-border) var(--fd-slider-fill));
}

.fd-slider::-moz-range-track {
	height: 0.375rem;
	border-radius: 9999px;
	background: linear-gradient(to right, var(--fd-ui-color-primary) var(--fd-slider-fill), var(--fd-ui-color-border) var(--fd-slider-fill));
}

.fd-slider::-webkit-slider-thumb {
	appearance: none;
	width: 1.25rem;
	height: 1.25rem;
	margin-top: -0.4375rem;
	border: 2px solid var(--fd-ui-color-primary);
	border-radius: 9999px;
	background: var(--fd-ui-color-surface);
}

.fd-slider::-moz-range-thumb {
	width: 1rem;
	height: 1rem;
	border: 2px solid var(--fd-ui-color-primary);
	border-radius: 9999px;
	background: var(--fd-ui-color-surface);
}

.fd-slider:focus-visible {
	outline: 2px solid var(--fd-ui-color-primary);
	outline-offset: 2px;
	border-radius: 9999px;
}
</style>
