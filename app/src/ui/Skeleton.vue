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
  <div class="fd:flex fd:flex-col fd:gap-2" aria-hidden="true" data-fd-component="skeleton">
    <div
      v-for="line in lines"
      :key="line"
      :class="[
        'fd:animate-fd-pulse fd:bg-ui-surface-muted',
        rounded === 'full' ? 'fd:rounded-full' : rounded === 'card' ? 'fd:rounded-2xl' : 'fd:rounded-lg',
      ]"
      :style="{ width: lines > 1 && line === lines ? '60%' : width, height }"
    />
  </div>
</template>
