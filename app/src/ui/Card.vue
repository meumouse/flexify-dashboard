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
    class="rounded-2xl border border-(--fd-ui-card-border) bg-(--fd-ui-card-bg) shadow-(--fd-ui-card-shadow) min-w-0"
    data-fd-component="card"
  >
    <header
      v-if="title || description || $slots.actions"
      :class="['flex flex-wrap items-start justify-between gap-3', flush ? 'p-(--fd-ui-card-padding) pb-4' : 'px-(--fd-ui-card-padding) pt-(--fd-ui-card-padding) pb-4']"
    >
      <div class="min-w-0">
        <h3 v-if="title" class="text-theme-md leading-tight text-(--fd-ui-card-title) font-(--fd-ui-heading-weight)">{{ title }}</h3>
        <p v-if="description" class="mt-1 text-theme-sm text-ui-muted">{{ description }}</p>
      </div>
      <div v-if="$slots.actions" class="flex shrink-0 items-center gap-2"><slot name="actions" /></div>
    </header>
    <div :class="[flush ? '' : title || description || $slots.actions ? 'px-(--fd-ui-card-padding) pb-(--fd-ui-card-padding)' : 'p-(--fd-ui-card-padding)', bodyClass]">
      <slot />
    </div>
    <footer v-if="$slots.footer" class="flex flex-wrap items-center justify-end gap-2 border-t border-(--fd-ui-card-border) px-(--fd-ui-card-padding) py-4">
      <slot name="footer" />
    </footer>
  </component>
</template>
