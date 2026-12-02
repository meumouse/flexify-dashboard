<script setup lang="ts">
import { MENU_SCRIPT_ID } from '@/shared/menu/read';
import ToastStack from '@/ui/ToastStack.vue';
import ConfirmHost from './ConfirmHost.vue';
import MediaPickerHost from './MediaPickerHost.vue';

/**
 * The frame of a screen that replaces a wp-admin page: the page background, the content width, and
 * the portal some kit components render into (`[data-fd-portal]`), and the hosts of the imperative
 * dialogs every screen may open: `useConfirm()` and `useMediaPicker()`.
 *
 * The toasts (`useToasts()`, one queue per page) are drawn once: by the admin shell when the screen
 * sits inside it — two stacks would show every message twice — and here otherwise. The confirmation
 * belongs to the screen's own Pinia, so the screen always hosts its own.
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

// The shell mounts wherever the plugin printed the admin menu.
const insideShell = typeof document !== 'undefined' && document.getElementById(MENU_SCRIPT_ID) !== null;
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
		<MediaPickerHost />
		<ToastStack v-if="!insideShell" />
		<div data-fd-portal />
	</div>
</template>
