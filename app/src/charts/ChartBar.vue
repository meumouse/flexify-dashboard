<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import { compactNumber, labelStep, niceMax, ticks, useElementWidth, type ChartPoint } from '@/charts/scale';

/**
 * Bar chart (spending per month…) drawn in SVG at the width it gets. Bars and grid read the chart
 * tokens; the values reach assistive technology through a visually hidden table (the drawing is one
 * image) and show in a tooltip on hover.
 */
const props = withDefaults(
  defineProps<{
    data: ChartPoint[];
    /** Accessible name of the chart. */
    label: string;
    height?: number;
    /** Bar color (CSS color or variable). */
    color?: string;
  }>(),
  { height: 220, color: 'var(--fd-ui-chart-1)' },
);

const id = `fd-chart-${useId()}`;
const root = ref<HTMLElement | null>(null);
const width = useElementWidth(root);
const active = ref<number | null>(null);

const AXIS = 40;
const BOTTOM = 26;
const TOP = 8;

const max = computed(() => niceMax(Math.max(0, ...props.data.map((point) => point.value))));
const axis = computed(() => ticks(max.value, 4));
const plotWidth = computed(() => Math.max(0, width.value - AXIS));
const plotHeight = computed(() => props.height - BOTTOM - TOP);
const slot = computed(() => (props.data.length ? plotWidth.value / props.data.length : 0));
const barWidth = computed(() => Math.max(4, Math.min(36, slot.value * 0.56)));
const step = computed(() => labelStep(props.data.length, plotWidth.value));

const y = (value: number) => TOP + plotHeight.value - (value / max.value) * plotHeight.value;

const bars = computed(() =>
  props.data.map((point, index) => {
    const top = y(point.value);

    return {
      ...point,
      index,
      x: AXIS + slot.value * index + (slot.value - barWidth.value) / 2,
      center: AXIS + slot.value * index + slot.value / 2,
      y: top,
      height: Math.max(point.value > 0 ? 2 : 0, TOP + plotHeight.value - top),
    };
  }),
);

const tooltip = computed(() => (active.value === null ? null : bars.value[active.value] ?? null));
</script>

<template>
  <div ref="root" class="fd:relative fd:w-full" data-fd-component="chart">
    <svg v-if="width > 0" :width="width" :height="height" role="img" :aria-labelledby="`${id}-title`" class="fd:block fd:overflow-visible">
      <title :id="`${id}-title`">{{ label }}</title>
      <g v-for="tick in axis" :key="tick">
        <line :x1="AXIS" :x2="width" :y1="y(tick)" :y2="y(tick)" stroke="var(--fd-ui-chart-grid)" stroke-dasharray="3 4" />
        <text :x="AXIS - 8" :y="y(tick)" text-anchor="end" dominant-baseline="middle" class="fd:fill-(--fd-ui-chart-axis) fd:text-theme-2xs">{{ compactNumber(tick) }}</text>
      </g>
      <g v-for="bar in bars" :key="bar.label">
        <rect
          :x="bar.x"
          :y="bar.y"
          :width="barWidth"
          :height="bar.height"
          rx="4"
          :fill="color"
          :opacity="active === null || active === bar.index ? 1 : 0.45"
          class="fd:transition-opacity fd:duration-(--fd-ui-duration)"
          @mouseenter="active = bar.index"
          @mouseleave="active = null"
        />
        <text v-if="bar.index % step === 0" :x="bar.center" :y="height - 6" text-anchor="middle" class="fd:fill-(--fd-ui-chart-axis) fd:text-theme-2xs">{{ bar.label }}</text>
      </g>
    </svg>
    <div
      v-if="tooltip"
      class="fd:pointer-events-none fd:absolute fd:z-10 fd:-translate-x-1/2 fd:-translate-y-full fd:whitespace-nowrap fd:rounded-lg fd:bg-(--fd-ui-chart-tooltip-bg) fd:px-2.5 fd:py-1.5 fd:text-theme-xs fd:text-(--fd-ui-chart-tooltip-text) fd:shadow-lg"
      :style="{ left: `${tooltip.center}px`, top: `${tooltip.y - 6}px` }"
      aria-hidden="true"
    >
      <span class="fd:block fd:text-theme-2xs fd:opacity-75">{{ tooltip.label }}</span>
      <strong class="fd:font-semibold">{{ tooltip.formatted ?? tooltip.value }}</strong>
    </div>
    <!-- The wrapper is what hides it: a table ignores `height` and `overflow`, so `sr-only` on the
         table itself leaves it at full height, out of flow, stretching the page past its end. -->
    <div class="fd:sr-only">
      <table>
        <caption>{{ label }}</caption>
        <tbody>
          <tr v-for="point in data" :key="point.label"><th scope="row">{{ point.label }}</th><td>{{ point.formatted ?? point.value }}</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
