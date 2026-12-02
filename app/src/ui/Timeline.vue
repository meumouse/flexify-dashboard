<script setup lang="ts">
export interface TimelineItem {
  id: string | number;
  title: string;
  date?: string;
  /** Plain text; rich content goes in the item slot. */
  text?: string;
  highlight?: boolean;
}

defineProps<{ items: TimelineItem[] }>();
</script>

<template>
  <ol class="relative flex flex-col gap-5 border-l border-ui-border pl-5" data-fd-component="timeline">
    <li v-for="item in items" :key="item.id" class="relative">
      <span :class="['absolute -left-[1.6rem] top-1 size-3 rounded-full ring-4 ring-(--fd-ui-card-bg)', item.highlight ? 'bg-ui-primary' : 'bg-ui-border']" />
      <p class="text-theme-sm font-medium text-ui-text">{{ item.title }}</p>
      <p v-if="item.date" class="text-theme-xs text-ui-muted">{{ item.date }}</p>
      <slot name="item" :item="item">
        <p v-if="item.text" class="mt-1 text-theme-sm text-ui-muted whitespace-pre-line">{{ item.text }}</p>
      </slot>
    </li>
  </ol>
</template>
