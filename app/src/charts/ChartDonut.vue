<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import { CHART_COLORS } from '@/charts/scale';

export interface DonutSegment {
  label: string;
  value: number;
  /** CSS color (default: the chart palette in order). */
  color?: string;
}

/**
 * Donut chart with its legend (orders by status…). The center shows the total, or the hovered
 * segment. Segments are circles with a dash array, so the chart scales with its box.
 */
const props = withDefaults(
  defineProps<{
    segments: DonutSegment[];
    /** Accessible name of the chart. */
    label: string;
    /** Text under the total. */
    totalLabel?: string;
    size?: number;
  }>(),
  { totalLabel: '', size: 168 },
);

const id = `fd-donut-${useId()}`;
const active = ref<number | null>(null);

const RADIUS = 15.915; // circumference 100: dash lengths are percentages.
const total = computed(() => props.segments.reduce((sum, segment) => sum + Math.max(0, segment.value), 0));

const arcs = computed(() => {
  let offset = 0;

  return props.segments.map((segment, index) => {
    const share = total.value > 0 ? (Math.max(0, segment.value) / total.value) * 100 : 0;
    const arc = { ...segment, index, share, color: segment.color ?? CHART_COLORS[index % CHART_COLORS.length], offset };

    offset += share;

    return arc;
  });
});

const center = computed(() => (active.value === null ? null : arcs.value[active.value]));
</script>

<template>
  <!-- Its own container: the legend goes beside the ring only when the card itself is wide enough. -->
  <div class="@container" data-fd-component="chart">
  <div class="flex flex-col items-center gap-5 @md:flex-row">
    <div class="relative shrink-0" :style="{ width: `${size}px`, height: `${size}px` }">
      <svg viewBox="0 0 42 42" class="size-full -rotate-90" role="img" :aria-labelledby="`${id}-title`">
        <title :id="`${id}-title`">{{ label }}</title>
        <circle cx="21" cy="21" :r="RADIUS" fill="none" stroke="var(--fd-ui-chart-grid)" stroke-width="5" />
        <circle
          v-for="arc in arcs"
          :key="arc.label"
          cx="21"
          cy="21"
          :r="RADIUS"
          fill="none"
          :stroke="arc.color"
          :stroke-width="active === arc.index ? 6.5 : 5"
          :stroke-dasharray="`${Math.max(0, arc.share - (arcs.length > 1 ? 0.6 : 0))} ${100 - Math.max(0, arc.share - (arcs.length > 1 ? 0.6 : 0))}`"
          :stroke-dashoffset="-arc.offset"
          class="transition-[stroke-width] duration-(--fd-ui-duration)"
          @mouseenter="active = arc.index"
          @mouseleave="active = null"
        />
      </svg>
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span class="text-title-xs font-semibold leading-none text-ui-text">{{ center ? center.value : total }}</span>
        <span class="mt-1 max-w-[70%] truncate text-theme-xs text-ui-muted">{{ center ? center.label : totalLabel }}</span>
      </div>
    </div>
    <ul class="flex w-full min-w-0 flex-col gap-2">
      <li
        v-for="arc in arcs"
        :key="arc.label"
        class="flex items-center gap-2 rounded-lg px-2 py-1 text-theme-sm transition-colors"
        :class="active === arc.index ? 'bg-ui-surface-muted' : ''"
        @mouseenter="active = arc.index"
        @mouseleave="active = null"
      >
        <span class="size-2.5 shrink-0 rounded-full" :style="{ background: arc.color }" aria-hidden="true" />
        <span class="min-w-0 flex-1 truncate text-ui-text">{{ arc.label }}</span>
        <span class="tabular-nums text-ui-muted">{{ arc.value }}</span>
        <span class="w-12 text-right tabular-nums text-theme-xs text-ui-muted">{{ Math.round(arc.share) }}%</span>
      </li>
    </ul>
  </div>
  </div>
</template>
