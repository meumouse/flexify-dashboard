<script setup lang="ts">
defineProps<{ label?: string }>();
</script>

<template>
  <div v-if="label" class="fd:flex fd:items-center fd:gap-3 fd:text-theme-xs fd:text-ui-muted" role="separator" data-fd-component="divider">
    <span class="fd:h-px fd:flex-1 fd:bg-ui-border" />
    {{ label }}
    <span class="fd:h-px fd:flex-1 fd:bg-ui-border" />
  </div>
  <hr v-else class="fd:h-px fd:border-0 fd:bg-ui-border" data-fd-component="divider" />
</template>
