<script setup lang="ts">
withDefaults(
  defineProps<{
    title?: string;
    description?: string;
    /** Remove the inner padding (tables, lists that run edge to edge). */
    flush?: boolean;
    tag?: string;
    /**
     * Classes for the wrapper around the default slot. A card that is a flex column with a part
     * that scrolls needs it: the wrapper sits between the card and that part, and unless it takes
     * the card's height too, `flex-1` and `h-full` below it measure against nothing and never scroll.
     */
    bodyClass?: string;
  }>(),
  { title: '', description: '', flush: false, tag: 'section', bodyClass: '' },
);
</script>

<template>
  <component
    :is="tag"
    class="fd:rounded-2xl fd:border fd:border-(--fd-ui-card-border) fd:bg-(--fd-ui-card-bg) fd:shadow-(--fd-ui-card-shadow) fd:min-w-0"
    data-fd-component="card"
  >
    <header
      v-if="title || description || $slots.actions"
      :class="['fd:flex fd:flex-wrap fd:items-start fd:justify-between fd:gap-3', flush ? 'fd:p-(--fd-ui-card-padding) fd:pb-4' : 'fd:px-(--fd-ui-card-padding) fd:pt-(--fd-ui-card-padding) fd:pb-4']"
    >
      <div class="fd:min-w-0">
        <h3 v-if="title" class="fd:text-theme-md fd:leading-tight fd:text-(--fd-ui-card-title) fd:font-(--fd-ui-heading-weight)">{{ title }}</h3>
        <p v-if="description" class="fd:mt-1 fd:text-theme-sm fd:text-ui-muted">{{ description }}</p>
      </div>
      <div v-if="$slots.actions" class="fd:flex fd:shrink-0 fd:items-center fd:gap-2"><slot name="actions" /></div>
    </header>
    <div :class="[flush ? '' : title || description || $slots.actions ? 'fd:px-(--fd-ui-card-padding) fd:pb-(--fd-ui-card-padding)' : 'fd:p-(--fd-ui-card-padding)', bodyClass]">
      <slot />
    </div>
    <footer v-if="$slots.footer" class="fd:flex fd:flex-wrap fd:items-center fd:justify-end fd:gap-2 fd:border-t fd:border-(--fd-ui-card-border) fd:px-(--fd-ui-card-padding) fd:py-4">
      <slot name="footer" />
    </footer>
  </component>
</template>
