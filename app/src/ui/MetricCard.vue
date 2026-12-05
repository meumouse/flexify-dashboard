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
      'fd:flex fd:min-w-0 fd:flex-col fd:gap-5 fd:rounded-2xl fd:border fd:border-(--fd-ui-card-border) fd:bg-(--fd-ui-card-bg) fd:p-5 fd:shadow-(--fd-ui-card-shadow) fd:@xs:p-6',
      to || href ? 'fd:transition-colors fd:hover:border-(--fd-ui-metric-hover-border) fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary' : '',
    ]"
    data-fd-component="metric-card"
  >
    <div class="fd:flex fd:items-start fd:justify-between fd:gap-3">
      <span v-if="icon" class="fd:flex fd:size-12 fd:shrink-0 fd:items-center fd:justify-center fd:rounded-xl fd:bg-(--fd-ui-metric-icon-bg) fd:text-(--fd-ui-metric-icon-color)">
        <Icon :icon="icon" :size="24" />
      </span>
      <Sparkline v-if="showSparkline" :values="sparkline" :width="88" :height="30" />
    </div>
    <div class="fd:flex fd:flex-wrap fd:items-end fd:justify-between fd:gap-2">
      <div class="fd:min-w-0">
        <p class="fd:text-theme-sm fd:text-ui-muted">{{ label }}</p>
        <p class="fd:mt-2 fd:truncate fd:text-title-sm fd:font-bold fd:leading-tight fd:text-ui-text">{{ value }}</p>
      </div>
      <TrendBadge v-if="trend !== null && trend !== undefined" :value="trend" />
    </div>
    <p v-if="hint || (trendLabel && trend !== null && trend !== undefined)" class="fd:-mt-2 fd:text-theme-xs fd:text-ui-muted">{{ hint || trendLabel }}</p>
  </component>
</template>
