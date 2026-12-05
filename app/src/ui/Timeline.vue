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
  <ol class="fd:relative fd:flex fd:flex-col fd:gap-5 fd:border-l fd:border-ui-border fd:pl-5" data-fd-component="timeline">
    <li v-for="item in items" :key="item.id" class="fd:relative">
      <span :class="['fd:absolute fd:-left-[1.6rem] fd:top-1 fd:size-3 fd:rounded-full fd:ring-4 fd:ring-(--fd-ui-card-bg)', item.highlight ? 'fd:bg-ui-primary' : 'fd:bg-ui-border']" />
      <p class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ item.title }}</p>
      <p v-if="item.date" class="fd:text-theme-xs fd:text-ui-muted">{{ item.date }}</p>
      <slot name="item" :item="item">
        <p v-if="item.text" class="fd:mt-1 fd:text-theme-sm fd:text-ui-muted fd:whitespace-pre-line">{{ item.text }}</p>
      </slot>
    </li>
  </ol>
</template>
