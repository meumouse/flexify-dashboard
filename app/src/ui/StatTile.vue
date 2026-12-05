<script setup lang="ts">
import Icon from '@/ui/icons/Icon.vue';
import type { IconRef } from '@/ui/icons/types';

withDefaults(defineProps<{ label: string; value: string | number; icon?: IconRef | string; hint?: string }>(), { icon: undefined, hint: '' });
</script>

<template>
  <div
    class="fd:flex fd:items-center fd:gap-4 fd:rounded-2xl fd:border fd:border-(--fd-ui-card-border) fd:bg-(--fd-ui-card-bg) fd:p-4 fd:shadow-(--fd-ui-card-shadow)"
    data-fd-component="stat-tile"
  >
    <span v-if="icon" class="fd:flex fd:size-11 fd:shrink-0 fd:items-center fd:justify-center fd:rounded-lg fd:bg-ui-primary/10 fd:text-ui-primary">
      <Icon :icon="icon" :size="22" />
    </span>
    <div class="fd:min-w-0">
      <p class="fd:text-theme-xs fd:text-ui-muted">{{ label }}</p>
      <p class="fd:truncate fd:text-theme-xl fd:font-semibold fd:text-ui-text">{{ value }}</p>
      <p v-if="hint" class="fd:text-theme-xs fd:text-ui-muted">{{ hint }}</p>
    </div>
  </div>
</template>
