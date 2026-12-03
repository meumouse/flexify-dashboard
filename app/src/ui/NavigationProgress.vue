<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';

/**
 * NavigationProgress: the thin bar across the top of the window while the next screen is on its way.
 *
 * Nobody knows how long a navigation takes, so the bar does not measure it: it moves fast at first
 * and ever slower, never arriving by itself, and jumps to the end when `active` goes off. A
 * navigation that finishes within `delay` shows nothing at all — a bar that flashes for an instant
 * reads as a glitch.
 *
 * It is a native `<progress>`, named by `label`. It never takes focus; whoever finishes the
 * navigation announces the new screen in a status region of its own.
 */
const props = withDefaults(
	defineProps<{
		/** Whether a navigation is under way. */
		active: boolean;
		/** Accessible name, e.g. "Loading the page". */
		label: string;
		/** Milliseconds a navigation may take before the bar shows. */
		delay?: number;
	}>(),
	{ delay: 120 },
);

/** How often the bar creeps forward, and how long it stays full before it fades. */
const STEP = 200;
const LINGER = 250;

const visible = ref(false);
const value = ref(0);

let showTimer: number | undefined;
let stepTimer: number | undefined;
let hideTimer: number | undefined;

function clearTimers(): void {
	window.clearTimeout(showTimer);
	window.clearInterval(stepTimer);
	window.clearTimeout(hideTimer);
}

function start(): void {
	clearTimers();

	showTimer = window.setTimeout(() => {
		value.value = 8;
		visible.value = true;
		// A tenth of what is left on each step: quick at first, never quite there.
		stepTimer = window.setInterval(() => (value.value += (92 - value.value) * 0.1), STEP);
	}, props.delay);
}

function finish(): void {
	clearTimers();

	if (!visible.value) {
		return;
	}

	value.value = 100;
	hideTimer = window.setTimeout(() => {
		visible.value = false;
		value.value = 0;
	}, LINGER);
}

watch(() => props.active, (active) => (active ? start() : finish()), { immediate: true });

onBeforeUnmount(clearTimers);
</script>

<template>
	<progress
		v-show="visible"
		:value="value"
		max="100"
		:aria-label="label"
		data-fd-component="navigation-progress"
		class="pointer-events-none fixed inset-x-0 top-0 z-[100000] block h-[3px] w-full appearance-none border-0 bg-transparent [&::-moz-progress-bar]:bg-ui-primary [&::-moz-progress-bar]:transition-[width] [&::-moz-progress-bar]:duration-200 [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-ui-primary [&::-webkit-progress-value]:transition-[inline-size] [&::-webkit-progress-value]:duration-200 motion-reduce:[&::-moz-progress-bar]:transition-none motion-reduce:[&::-webkit-progress-value]:transition-none"
	/>
</template>
