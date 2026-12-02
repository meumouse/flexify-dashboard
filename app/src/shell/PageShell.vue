<script setup lang="ts">
import ConfirmHost from './ConfirmHost.vue';
import ToastStack from '@/ui/ToastStack.vue';

/**
 * The frame of a screen that replaces a wp-admin page: the page background, the content width, and
 * what every screen shares — the toasts (`useToasts()`), the confirmation (`useConfirm()`) and the
 * portal some kit components render into (`[data-fd-portal]`).
 *
 * WordPress pads `#wpcontent` and `#wpbody-content`; the screen draws its own spacing, so the frame
 * zeroes them while it is on the page.
 */
withDefaults(
	defineProps<{
		/** `full` fills the screen (editors, wide tables); `default` caps the content at 1536px. */
		width?: 'default' | 'full';
	}>(),
	{ width: 'default' },
);
</script>

<template>
	<div class="font-sans text-ui-text" data-fd-component="page-shell">
		<component :is="'style'">#wpcontent{padding:0}#wpbody-content{padding:0}</component>
		<div class="min-h-[var(--fd-body-height)] bg-ui-background">
			<main :class="['mx-auto w-full p-4 pb-20 md:p-6', width === 'default' ? 'max-w-[1536px]' : '']">
				<slot />
			</main>
		</div>
		<ConfirmHost />
		<ToastStack />
		<div data-fd-portal />
	</div>
</template>
