<script setup lang="ts">
import Icon from '@/ui/icons/Icon.vue';
import type { IconRef } from '@/ui/icons/types';

withDefaults(defineProps<{ icon?: IconRef | string; title: string; description?: string }>(), { icon: 'package', description: '' });
</script>

<template>
  <div class="flex flex-col items-center gap-3 px-4 py-10 text-center" data-fd-component="empty-state">
    <span class="flex size-14 items-center justify-center rounded-full bg-ui-surface-muted text-ui-muted">
      <Icon :icon="icon" :size="28" />
    </span>
    <div class="max-w-sm">
      <p class="text-theme-md font-medium text-ui-text">{{ title }}</p>
      <p v-if="description" class="mt-1 text-theme-sm text-ui-muted">{{ description }}</p>
    </div>
    <div v-if="$slots.default" class="mt-2 flex flex-wrap justify-center gap-2"><slot /></div>
  </div>
</template>
