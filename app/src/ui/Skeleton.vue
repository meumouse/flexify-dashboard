<script setup lang="ts">
withDefaults(
  defineProps<{
    width?: string;
    height?: string;
    /** Number of stacked lines. */
    lines?: number;
    rounded?: 'control' | 'card' | 'full';
  }>(),
  { width: '100%', height: '1rem', lines: 1, rounded: 'control' },
);
</script>

<template>
  <div class="flex flex-col gap-2" aria-hidden="true" data-fd-component="skeleton">
    <div
      v-for="line in lines"
      :key="line"
      :class="[
        'animate-fd-pulse bg-ui-surface-muted',
        rounded === 'full' ? 'rounded-full' : rounded === 'card' ? 'rounded-2xl' : 'rounded-lg',
      ]"
      :style="{ width: lines > 1 && line === lines ? '60%' : width, height }"
    />
  </div>
</template>
