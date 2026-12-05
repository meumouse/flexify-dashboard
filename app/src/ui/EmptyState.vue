<script setup lang="ts">
import Icon from '@/ui/icons/Icon.vue';
import type { IconRef } from '@/ui/icons/types';

withDefaults(defineProps<{ icon?: IconRef | string; title: string; description?: string }>(), { icon: 'package', description: '' });
</script>

<template>
  <div class="fd:flex fd:flex-col fd:items-center fd:gap-3 fd:px-4 fd:py-10 fd:text-center" data-fd-component="empty-state">
    <span class="fd:flex fd:size-14 fd:items-center fd:justify-center fd:rounded-full fd:bg-ui-surface-muted fd:text-ui-muted">
      <Icon :icon="icon" :size="28" />
    </span>
    <div class="fd:max-w-sm">
      <p class="fd:text-theme-md fd:font-medium fd:text-ui-text">{{ title }}</p>
      <p v-if="description" class="fd:mt-1 fd:text-theme-sm fd:text-ui-muted">{{ description }}</p>
    </div>
    <div v-if="$slots.default" class="fd:mt-2 fd:flex fd:flex-wrap fd:justify-center fd:gap-2"><slot /></div>
  </div>
</template>
