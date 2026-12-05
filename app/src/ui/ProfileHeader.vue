<script setup lang="ts">
/**
 * Top of a profile: the avatar (slot), the name, the e-mail and a line of details, with room on the
 * right (`aside`) for a progress ring or actions. Stacks and centers on narrow containers.
 */
withDefaults(defineProps<{ name: string; email?: string; meta?: string }>(), { email: '', meta: '' });
</script>

<template>
  <section
    class="fd:@container fd:rounded-2xl fd:border fd:border-(--fd-ui-card-border) fd:bg-(--fd-ui-card-bg) fd:p-(--fd-ui-card-padding) fd:shadow-(--fd-ui-card-shadow)"
    data-fd-component="profile-header"
  >
    <div class="fd:flex fd:flex-col fd:items-center fd:gap-5 fd:text-center fd:@xl:flex-row fd:@xl:text-left">
      <div class="fd:shrink-0"><slot name="avatar" /></div>
      <div class="fd:min-w-0 fd:flex-1">
        <h2 class="fd:truncate fd:text-theme-xl fd:text-(--fd-ui-heading-color) fd:font-(--fd-ui-heading-weight)">{{ name }}</h2>
        <p v-if="email" class="fd:truncate fd:text-theme-sm fd:text-ui-muted">{{ email }}</p>
        <p v-if="meta" class="fd:mt-1 fd:text-theme-xs fd:text-ui-muted">{{ meta }}</p>
      </div>
      <div v-if="$slots.aside" class="fd:shrink-0"><slot name="aside" /></div>
    </div>
  </section>
</template>
