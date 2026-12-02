<script setup lang="ts">
import Icon from '@/ui/icons/Icon.vue';
import type { IconRef } from '@/ui/icons/types';

withDefaults(defineProps<{ label: string; value: string | number; icon?: IconRef | string; hint?: string }>(), { icon: undefined, hint: '' });
</script>

<template>
  <div
    class="flex items-center gap-4 rounded-2xl border border-(--fd-ui-card-border) bg-(--fd-ui-card-bg) p-4 shadow-(--fd-ui-card-shadow)"
    data-fd-component="stat-tile"
  >
    <span v-if="icon" class="flex size-11 shrink-0 items-center justify-center rounded-lg bg-ui-primary/10 text-ui-primary">
      <Icon :icon="icon" :size="22" />
    </span>
    <div class="min-w-0">
      <p class="text-theme-xs text-ui-muted">{{ label }}</p>
      <p class="truncate text-theme-xl font-semibold text-ui-text">{{ value }}</p>
      <p v-if="hint" class="text-theme-xs text-ui-muted">{{ hint }}</p>
    </div>
  </div>
</template>
