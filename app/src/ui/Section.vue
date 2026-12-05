<script setup lang="ts">
withDefaults(defineProps<{ title?: string; description?: string }>(), { title: '', description: '' });
</script>

<template>
  <section class="fd:flex fd:flex-col fd:gap-4" data-fd-component="section">
    <header v-if="title || description || $slots.actions" class="fd:flex fd:flex-wrap fd:items-end fd:justify-between fd:gap-3">
      <div>
        <h2 v-if="title" class="fd:text-theme-xl fd:text-(--fd-ui-heading-color) fd:font-(--fd-ui-heading-weight)">{{ title }}</h2>
        <p v-if="description" class="fd:mt-0.5 fd:text-theme-sm fd:text-ui-muted">{{ description }}</p>
      </div>
      <slot name="actions" />
    </header>
    <slot />
  </section>
</template>
