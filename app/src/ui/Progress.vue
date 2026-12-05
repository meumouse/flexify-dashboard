<script setup lang="ts">
import { computed } from 'vue';

/**
 * Progress: a bar or a ring (downloads left, profile completion, days to a renewal). The value is a
 * percentage; `label` names it for assistive technology and the ring shows `display` in its center.
 */
const props = withDefaults(
  defineProps<{
    value: number;
    label: string;
    variant?: 'bar' | 'ring';
    tone?: 'primary' | 'success' | 'warning' | 'danger';
    /** Ring size in pixels. */
    size?: number;
    /** Text in the center of the ring (default: the percentage). */
    display?: string;
  }>(),
  { variant: 'bar', tone: 'primary', size: 96, display: undefined },
);

const percent = computed(() => Math.min(100, Math.max(0, Number.isFinite(props.value) ? props.value : 0)));
const color = computed(() => ({ primary: 'var(--fd-ui-color-primary)', success: 'var(--fd-ui-color-success)', warning: 'var(--fd-ui-color-warning)', danger: 'var(--fd-ui-color-danger)' })[props.tone]);
</script>

<template>
  <div
    v-if="variant === 'bar'"
    role="progressbar"
    :aria-label="label"
    :aria-valuenow="Math.round(percent)"
    aria-valuemin="0"
    aria-valuemax="100"
    class="fd:h-2 fd:w-full fd:overflow-hidden fd:rounded-full fd:bg-(--fd-ui-progress-track)"
    data-fd-component="progress"
  >
    <div class="fd:h-full fd:rounded-full fd:transition-[width] fd:duration-500" :style="{ width: `${percent}%`, background: color }" />
  </div>
  <div
    v-else
    role="progressbar"
    :aria-label="label"
    :aria-valuenow="Math.round(percent)"
    :aria-valuetext="display"
    aria-valuemin="0"
    aria-valuemax="100"
    class="fd:relative fd:shrink-0"
    :style="{ width: `${size}px`, height: `${size}px` }"
    data-fd-component="progress"
  >
    <svg viewBox="0 0 42 42" class="fd:size-full fd:-rotate-90" aria-hidden="true">
      <circle cx="21" cy="21" r="17" fill="none" stroke="var(--fd-ui-progress-track)" stroke-width="4" />
      <circle cx="21" cy="21" r="17" fill="none" :stroke="color" stroke-width="4" stroke-linecap="round" :stroke-dasharray="`${(percent / 100) * 106.8} 106.8`" class="fd:transition-[stroke-dasharray] fd:duration-500" />
    </svg>
    <!-- The value is announced through aria-valuenow / aria-valuetext: the center text would repeat it. -->
    <span aria-hidden="true" class="fd:absolute fd:inset-0 fd:flex fd:items-center fd:justify-center fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ display ?? `${Math.round(percent)}%` }}</span>
  </div>
</template>
