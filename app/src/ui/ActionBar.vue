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
    class="fd:sticky fd:bottom-[var(--fd-ui-bottom-bar,0px)] fd:z-10 fd:-mx-(--fd-ui-card-padding) fd:-mb-(--fd-ui-card-padding) fd:flex fd:gap-2 fd:border-t fd:border-(--fd-ui-card-border) fd:rounded-b-2xl fd:bg-(--fd-ui-card-bg) fd:px-(--fd-ui-card-padding) fd:py-3 fd:*:min-w-0 fd:*:flex-1 fd:@2xl:static fd:@2xl:m-0 fd:@2xl:rounded-none fd:@2xl:justify-end fd:@2xl:border-0 fd:@2xl:bg-transparent fd:@2xl:p-0 fd:@2xl:*:flex-none"
    data-fd-component="action-bar"
  >
    <slot />
  </div>
</template>
