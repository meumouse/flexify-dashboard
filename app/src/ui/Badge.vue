<script setup lang="ts">
import Icon from '@/ui/icons/Icon.vue';
import type { IconRef } from '@/ui/icons/types';

export type BadgeTone = 'neutral' | 'success' | 'info' | 'warning' | 'danger';

withDefaults(defineProps<{ tone?: BadgeTone; icon?: IconRef | string }>(), { tone: 'neutral', icon: undefined });

const tones: Record<BadgeTone, string> = {
  neutral: 'fd:bg-(--fd-ui-badge-neutral-bg) fd:text-(--fd-ui-badge-neutral-text)',
  success: 'fd:bg-(--fd-ui-badge-success-bg) fd:text-(--fd-ui-badge-success-text)',
  info: 'fd:bg-(--fd-ui-badge-info-bg) fd:text-(--fd-ui-badge-info-text)',
  warning: 'fd:bg-(--fd-ui-badge-warning-bg) fd:text-(--fd-ui-badge-warning-text)',
  danger: 'fd:bg-(--fd-ui-badge-danger-bg) fd:text-(--fd-ui-badge-danger-text)',
};
</script>

<template>
  <span
    :class="['fd:inline-flex fd:items-center fd:gap-1 fd:rounded-full fd:px-2.5 fd:py-0.5 fd:text-theme-xs fd:font-medium fd:whitespace-nowrap', tones[tone]]"
    data-fd-component="badge"
    :data-fd-variant="tone"
  >
    <Icon v-if="icon" :icon="icon" :size="14" />
    <slot />
  </span>
</template>
