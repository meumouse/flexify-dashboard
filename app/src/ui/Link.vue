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
      'inline-flex items-center gap-1 underline-offset-2 transition-colors duration-(--fd-ui-duration) hover:underline',
      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-primary rounded-sm',
      muted ? 'text-ui-muted hover:text-ui-text' : 'text-(--fd-ui-link-color) hover:text-(--fd-ui-link-hover-color)',
    ]"
    data-fd-component="link"
  >
    <slot />
  </component>
</template>
