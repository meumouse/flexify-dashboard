<script setup lang="ts">
import { inject } from 'vue';
import { HOSTED_BY_SHELL } from '@/core/mount';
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
 * and the media picker read a Pinia store: a screen on its own Pinia hosts its own, and a screen the
 * shell hosts on the shell's Pinia leaves them to the shell, for the same reason as the toasts.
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
const hosted = inject(HOSTED_BY_SHELL, false);
</script>

<template>
	<div class="fd:font-sans fd:text-ui-text" data-fd-component="page-shell">
		<component :is="'style'">#wpcontent{padding:0}#wpbody-content{padding:0}</component>
		<div class="fd:min-h-[var(--fd-body-height)] fd:bg-ui-background">
			<main :class="['fd:mx-auto fd:w-full fd:p-4 fd:pb-20 fd:md:p-6', width === 'default' ? 'fd:max-w-[1536px]' : '']">
				<slot />
			</main>
		</div>
		<ConfirmHost v-if="!hosted" />
		<MediaPickerHost v-if="!hosted" />
		<ToastStack v-if="!insideShell" />
		<div data-fd-portal />
	</div>
</template>
