<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';

const props = defineProps<{
  /** Router path (inside the app). */
  to?: string;
  /** Plain URL (outside the app, or a full page load). */
  href?: string;
  target?: string;
  muted?: boolean;
}>();

const tag = computed(() => (props.to ? RouterLink : 'a'));
const attrs = computed(() =>
  props.to ? { to: props.to } : { href: props.href, target: props.target, rel: props.target === '_blank' ? 'noopener' : undefined },
);
</script>

<template>
  <component
    :is="tag"
    v-bind="attrs"
    :class="[
      'fd:inline-flex fd:items-center fd:gap-1 fd:underline-offset-2 fd:transition-colors fd:duration-(--fd-ui-duration) fd:hover:underline',
      'fd:focus-visible:outline-2 fd:focus-visible:outline-offset-2 fd:focus-visible:outline-ui-primary fd:rounded-sm',
      muted ? 'fd:text-ui-muted fd:hover:text-ui-text' : 'fd:text-(--fd-ui-link-color) fd:hover:text-(--fd-ui-link-hover-color)',
    ]"
    data-fd-component="link"
  >
    <slot />
  </component>
</template>
