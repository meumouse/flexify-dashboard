<script setup lang="ts">
import type ApexCharts from 'apexcharts';
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import Skeleton from '@/ui/Skeleton.vue';

/**
 * An ApexCharts chart, for the large charts with several series (revenue over time, page views and
 * visitors). The kit's SVG charts cover the small ones; this is the one place the 150 kB library is
 * used, and it is fetched only when a chart like this is on screen (D2 in the plan).
 *
 * The colours follow the page: the chart is redrawn when the scheme changes, since ApexCharts does
 * not read CSS variables.
 */
const props = withDefaults(
	defineProps<{
		type: 'area' | 'line' | 'bar' | 'donut';
		series: { name: string; data: number[] }[] | number[];
		categories?: string[];
		height?: number;
		/** Accessible name of the chart; the figures should also be readable elsewhere on the card. */
		label: string;
		/** Value formatter for the axis and the tooltip. */
		format?: (value: number) => string;
		/** Series colours; the accent and TailAdmin's success colour by default. */
		colors?: string[];
		/** Extra ApexCharts options, merged over the defaults. */
		options?: Record<string, unknown>;
	}>(),
	{ categories: () => [], height: 256, format: undefined, colors: () => ['#008aff', '#12b76a', '#f79009'], options: () => ({}) },
);

const element = ref<HTMLElement | null>(null);
const chart = shallowRef<ApexCharts | null>(null);
const ready = ref(false);

const dark = () => document.body.classList.contains('dark');

function build(): Record<string, unknown> {
	const isDark = dark();

	return {
		chart: { type: props.type, height: props.height, toolbar: { show: false }, accessibility: { description: props.label }, fontFamily: 'inherit', foreColor: isDark ? '#98A2B3' : '#667085', animations: { enabled: false }, background: 'transparent' },
		series: props.series,
		colors: props.colors,
		dataLabels: { enabled: false },
		stroke: { curve: 'smooth', width: props.type === 'bar' ? 0 : 2 },
		fill: props.type === 'area' ? { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.3, opacityTo: 0.02, stops: [0, 90, 100] } } : {},
		grid: { borderColor: isDark ? '#1D2939' : '#F2F4F7', strokeDashArray: 4, xaxis: { lines: { show: false } } },
		xaxis: { categories: props.categories, axisBorder: { show: false }, axisTicks: { show: false } },
		yaxis: props.format ? { labels: { formatter: props.format } } : {},
		tooltip: { theme: isDark ? 'dark' : 'light', y: props.format ? { formatter: props.format } : {} },
		legend: { position: 'top', horizontalAlign: 'right' },
		plotOptions: { bar: { borderRadius: 4, columnWidth: '45%' } },
		theme: { mode: isDark ? 'dark' : 'light' },
		...props.options,
	};
}

let observer: MutationObserver | undefined;

onMounted(async () => {
	const { default: ApexCharts } = await import('apexcharts');

	if (!element.value) {
		return;
	}

	const instance = new ApexCharts(element.value, build());

	await instance.render();
	chart.value = instance;
	ready.value = true;

	observer = new MutationObserver(() => chart.value?.updateOptions(build()));
	observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
});

watch(
	() => [props.series, props.categories],
	() => chart.value?.updateOptions(build()),
	{ deep: true },
);

onBeforeUnmount(() => {
	observer?.disconnect();
	chart.value?.destroy();
});
</script>

<template>
	<div class="fd:relative" :style="{ minHeight: `${height}px` }" data-fd-component="apex-chart">
		<Skeleton v-if="!ready" :height="`${height}px`" rounded="card" class="fd:absolute fd:inset-0" />
		<!-- ApexCharts labels its own SVG (from accessibility.description) and makes the legend and the
		     data points keyboard-operable; a role="img" wrapper would turn those controls into a picture. -->
		<div ref="element" />
	</div>
</template>
