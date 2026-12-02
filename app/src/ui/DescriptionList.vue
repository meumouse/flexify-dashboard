<script setup lang="ts">
export interface DescriptionItem {
  label: string;
  value: string | number | null | undefined;
}

withDefaults(defineProps<{ items: DescriptionItem[]; columns?: 1 | 2 }>(), { columns: 1 });
</script>

<template>
  <dl :class="['grid gap-x-6 gap-y-3 text-theme-sm', columns === 2 ? '@2xl:grid-cols-2' : '']" data-fd-component="description-list">
    <div v-for="item in items" :key="item.label" class="flex flex-col gap-0.5">
      <dt class="text-theme-xs text-ui-muted">{{ item.label }}</dt>
      <dd class="text-ui-text break-words">{{ item.value ?? '—' }}</dd>
    </div>
  </dl>
</template>
