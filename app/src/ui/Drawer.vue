<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import IconButton from './IconButton.vue';
import { useModalDialog } from '@/composables/useModalDialog';
import { __ } from '@/core/i18n';

/**
 * Off-canvas panel (the navigation on phones, filters, details): a native modal `<dialog>` that slides
 * in from a side or, as a bottom sheet, from the bottom (modern-web-guidance, `navigation-drawer`).
 * Escape, the back gesture, a click on the backdrop and the close button dismiss it; focus stays inside
 * while it is open and returns to the trigger afterwards. Side panels start below the WordPress
 * toolbar when it shows.
 */
const open = defineModel<boolean>('open', { default: false });

const props = withDefaults(
	defineProps<{
		/** Accessible name (also the visible title unless `hideHeader`). */
		title: string;
		side?: 'left' | 'right' | 'bottom';
		/** Width of side drawers (CSS length). */
		width?: string;
		/** Hide the title bar (the slot renders its own header and close control). */
		hideHeader?: boolean;
	}>(),
	{ side: 'left', width: 'min(20rem, 86vw)', hideHeader: false },
);

const id = `fd-drawer-${useId()}`;
const dialog = ref<HTMLDialogElement | null>(null);
const { handlers } = useModalDialog(dialog, open);

/* A dialog is centred by `margin: auto`; each side pins it to one edge instead. */
const placement = computed(
	() =>
		({
			left: 'm-0 mr-auto mt-[var(--wp-admin--admin-bar--height,0px)] h-[calc(100dvh-var(--wp-admin--admin-bar--height,0px))] max-h-none open:animate-fd-slide-right',
			right: 'm-0 ml-auto mt-[var(--wp-admin--admin-bar--height,0px)] h-[calc(100dvh-var(--wp-admin--admin-bar--height,0px))] max-h-none open:animate-fd-slide-left',
			bottom: 'm-0 mt-auto w-full max-w-full max-h-[92dvh] rounded-t-2xl pb-[env(safe-area-inset-bottom)] open:animate-fd-slide-up',
		})[props.side],
);
</script>

<template>
	<dialog
		ref="dialog"
		closedby="any"
		:aria-labelledby="`${id}-title`"
		:class="['fd-dialog flex-col overflow-hidden border-0 bg-(--fd-ui-drawer-bg) p-0 text-ui-text shadow-xl open:flex backdrop:bg-(--fd-ui-modal-overlay)', placement]"
		:style="side === 'bottom' ? undefined : { width }"
		data-fd-component="drawer"
		:data-fd-variant="side"
		v-on="handlers"
	>
		<template v-if="open">
			<span v-if="side === 'bottom'" aria-hidden="true" class="mx-auto mt-2 block h-1 w-10 shrink-0 rounded-full bg-ui-border" />
			<header v-if="!hideHeader" class="flex items-center justify-between gap-3 border-b border-ui-border px-4 py-3">
				<h1 :id="`${id}-title`" class="text-theme-md font-(--fd-ui-heading-weight) text-ui-text">{{ title }}</h1>
				<IconButton icon="x" :label="__('Close')" size="sm" @click="open = false" />
			</header>
			<h1 v-else :id="`${id}-title`" class="sr-only">{{ title }}</h1>
			<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
				<slot :close="() => (open = false)" />
			</div>
			<footer v-if="$slots.footer" class="border-t border-ui-border px-4 py-3">
				<slot name="footer" />
			</footer>
		</template>
	</dialog>
</template>
