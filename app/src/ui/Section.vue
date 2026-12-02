<script setup lang="ts">
withDefaults(defineProps<{ title?: string; description?: string }>(), { title: '', description: '' });
</script>

<template>
  <section class="flex flex-col gap-4" data-fd-component="section">
    <header v-if="title || description || $slots.actions" class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 v-if="title" class="text-theme-xl text-(--fd-ui-heading-color) font-(--fd-ui-heading-weight)">{{ title }}</h2>
        <p v-if="description" class="mt-0.5 text-theme-sm text-ui-muted">{{ description }}</p>
      </div>
      <slot name="actions" />
    </header>
    <slot />
  </section>
</template>
