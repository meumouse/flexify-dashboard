<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import Icon from '@/ui/icons/Icon.vue';
import Sparkline from '@/charts/Sparkline.vue';
import TrendBadge from './TrendBadge.vue';
import type { IconRef } from '@/ui/icons/types';

/**
 * A number that matters (orders, total spent…): icon in a tinted box, label, value, an optional trend
 * badge with its comparison and a sparkline. With `to` or `href` the whole card is a link.
 */
const props = withDefaults(
  defineProps<{
    label: string;
    value: string | number;
    icon?: IconRef | string;
    /** Change in percent (TrendBadge); null or undefined hides it. */
    trend?: number | null;
    /** What the trend compares ("vs. previous 30 days"). */
    trendLabel?: string;
    hint?: string;
    sparkline?: number[];
    to?: string;
    href?: string;
  }>(),
  { icon: undefined, trend: null, trendLabel: '', hint: '', sparkline: () => [], to: undefined, href: undefined },
);

const tag = computed(() => (props.to ? RouterLink : props.href ? 'a' : 'div'));
const attrs = computed(() => (props.to ? { to: props.to } : props.href ? { href: props.href } : {}));

/** A flat line (no orders, the same total every month) says nothing: no sparkline then. */
const showSparkline = computed(() => props.sparkline.length > 1 && props.sparkline.some((value) => value !== props.sparkline[0]));
</script>

<template>
  <component
    :is="tag"
    v-bind="attrs"
    :class="[
      'flex min-w-0 flex-col gap-5 rounded-2xl border border-(--fd-ui-card-border) bg-(--fd-ui-card-bg) p-5 shadow-(--fd-ui-card-shadow) @xs:p-6',
      to || href ? 'transition-colors hover:border-(--fd-ui-metric-hover-border) focus-visible:outline-2 focus-visible:outline-ui-primary' : '',
    ]"
    data-fd-component="metric-card"
  >
    <div class="flex items-start justify-between gap-3">
      <span v-if="icon" class="flex size-12 shrink-0 items-center justify-center rounded-xl bg-(--fd-ui-metric-icon-bg) text-(--fd-ui-metric-icon-color)">
        <Icon :icon="icon" :size="24" />
      </span>
      <Sparkline v-if="showSparkline" :values="sparkline" :width="88" :height="30" />
    </div>
    <div class="flex flex-wrap items-end justify-between gap-2">
      <div class="min-w-0">
        <p class="text-theme-sm text-ui-muted">{{ label }}</p>
        <p class="mt-2 truncate text-title-sm font-bold leading-tight text-ui-text">{{ value }}</p>
      </div>
      <TrendBadge v-if="trend !== null && trend !== undefined" :value="trend" />
    </div>
    <p v-if="hint || (trendLabel && trend !== null && trend !== undefined)" class="-mt-2 text-theme-xs text-ui-muted">{{ hint || trendLabel }}</p>
  </component>
</template>
