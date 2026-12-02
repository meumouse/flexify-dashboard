<script setup lang="ts">
defineProps<{ label?: string }>();
</script>

<template>
  <div v-if="label" class="flex items-center gap-3 text-theme-xs text-ui-muted" role="separator" data-fd-component="divider">
    <span class="h-px flex-1 bg-ui-border" />
    {{ label }}
    <span class="h-px flex-1 bg-ui-border" />
  </div>
  <hr v-else class="h-px border-0 bg-ui-border" data-fd-component="divider" />
</template>
