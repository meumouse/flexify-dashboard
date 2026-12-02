<script setup lang="ts">
import Icon from '@/ui/icons/Icon.vue';
import type { IconRef } from '@/ui/icons/types';

export type BadgeTone = 'neutral' | 'success' | 'info' | 'warning' | 'danger';

withDefaults(defineProps<{ tone?: BadgeTone; icon?: IconRef | string }>(), { tone: 'neutral', icon: undefined });

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-(--fd-ui-badge-neutral-bg) text-(--fd-ui-badge-neutral-text)',
  success: 'bg-(--fd-ui-badge-success-bg) text-(--fd-ui-badge-success-text)',
  info: 'bg-(--fd-ui-badge-info-bg) text-(--fd-ui-badge-info-text)',
  warning: 'bg-(--fd-ui-badge-warning-bg) text-(--fd-ui-badge-warning-text)',
  danger: 'bg-(--fd-ui-badge-danger-bg) text-(--fd-ui-badge-danger-text)',
};
</script>

<template>
  <span
    :class="['inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-theme-xs font-medium whitespace-nowrap', tones[tone]]"
    data-fd-component="badge"
    :data-fd-variant="tone"
  >
    <Icon v-if="icon" :icon="icon" :size="14" />
    <slot />
  </span>
</template>
