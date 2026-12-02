<script setup lang="ts">
/**
 * Actions at the end of a page form (Cancel, Save). In a narrow panel (a phone) the bar sticks to the
 * bottom of the screen while the form scrolls, edge to edge in its card, above the tab bar of the
 * Canvas dashboard (`--fd-ui-bottom-bar`, which the shell sets to 0 while the keyboard is open), with
 * buttons sharing the width. Wider, it sits at the end of the form, the buttons on the right.
 */
</script>

<template>
  <div
    class="sticky bottom-[var(--fd-ui-bottom-bar,0px)] z-10 -mx-(--fd-ui-card-padding) -mb-(--fd-ui-card-padding) flex gap-2 border-t border-(--fd-ui-card-border) rounded-b-2xl bg-(--fd-ui-card-bg) px-(--fd-ui-card-padding) py-3 *:min-w-0 *:flex-1 @2xl:static @2xl:m-0 @2xl:rounded-none @2xl:justify-end @2xl:border-0 @2xl:bg-transparent @2xl:p-0 @2xl:*:flex-none"
    data-fd-component="action-bar"
  >
    <slot />
  </div>
</template>
