<script setup lang="ts">
/**
 * Top of a profile: the avatar (slot), the name, the e-mail and a line of details, with room on the
 * right (`aside`) for a progress ring or actions. Stacks and centers on narrow containers.
 */
withDefaults(defineProps<{ name: string; email?: string; meta?: string }>(), { email: '', meta: '' });
</script>

<template>
  <section
    class="@container rounded-2xl border border-(--fd-ui-card-border) bg-(--fd-ui-card-bg) p-(--fd-ui-card-padding) shadow-(--fd-ui-card-shadow)"
    data-fd-component="profile-header"
  >
    <div class="flex flex-col items-center gap-5 text-center @xl:flex-row @xl:text-left">
      <div class="shrink-0"><slot name="avatar" /></div>
      <div class="min-w-0 flex-1">
        <h2 class="truncate text-theme-xl text-(--fd-ui-heading-color) font-(--fd-ui-heading-weight)">{{ name }}</h2>
        <p v-if="email" class="truncate text-theme-sm text-ui-muted">{{ email }}</p>
        <p v-if="meta" class="mt-1 text-theme-xs text-ui-muted">{{ meta }}</p>
      </div>
      <div v-if="$slots.aside" class="shrink-0"><slot name="aside" /></div>
    </div>
  </section>
</template>
