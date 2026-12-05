<script setup lang="ts">
export interface DescriptionItem {
  label: string;
  value: string | number | null | undefined;
}

withDefaults(defineProps<{ items: DescriptionItem[]; columns?: 1 | 2 }>(), { columns: 1 });
</script>

<template>
  <dl :class="['fd:grid fd:gap-x-6 fd:gap-y-3 fd:text-theme-sm', columns === 2 ? 'fd:@2xl:grid-cols-2' : '']" data-fd-component="description-list">
    <div v-for="item in items" :key="item.label" class="fd:flex fd:flex-col fd:gap-0.5">
      <dt class="fd:text-theme-xs fd:text-ui-muted">{{ item.label }}</dt>
      <dd class="fd:text-ui-text fd:break-words">{{ item.value ?? '—' }}</dd>
    </div>
  </dl>
</template>
