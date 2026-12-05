<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import IconButton from './IconButton.vue';
import { useModalDialog } from '@/composables/useModalDialog';
import { __ } from '@/core/i18n';

/**
 * Off-canvas panel (the navigation on phones, filters, details): a native modal `<dialog>` that slides
 * in from a side or, as a bottom sheet, from the bottom (modern-web-guidance, `navigation-drawer`).
 * Escape, the back gesture, a click on the backdrop and the close button dismiss it; focus stays inside
 * while it is open and returns to the trigger afterwards. It slides back out the way it came in
 * (ui/styles/theme.css), keeping its content until it is gone. Side panels take the full height: in
 * the top layer, above a backdrop, there is nothing for them to leave room for.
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
const { handlers, shown } = useModalDialog(dialog, open, true, true);

/* A dialog is centred by `margin: auto`; each side pins it to one edge instead. */
const placement = computed(
	() =>
		({
			left: 'fd:m-0 fd:mr-auto fd:h-dvh fd:max-h-none fd:open:animate-fd-slide-right',
			right: 'fd:m-0 fd:ml-auto fd:h-dvh fd:max-h-none fd:open:animate-fd-slide-left',
			bottom: 'fd:m-0 fd:mt-auto fd:w-full fd:max-w-full fd:max-h-[92dvh] fd:rounded-t-2xl fd:pb-[env(safe-area-inset-bottom)] fd:open:animate-fd-slide-up',
		})[props.side],
);
</script>

<template>
	<dialog
		ref="dialog"
		closedby="any"
		:aria-labelledby="`${id}-title`"
		:class="['fd-dialog fd:flex-col fd:overflow-hidden fd:border-0 fd:bg-(--fd-ui-drawer-bg) fd:p-0 fd:text-ui-text fd:shadow-xl fd:open:flex fd:backdrop:bg-(--fd-ui-modal-overlay)', placement]"
		:style="side === 'bottom' ? undefined : { width }"
		data-fd-component="drawer"
		:data-fd-variant="side"
		v-on="handlers"
	>
		<template v-if="open || shown">
			<span v-if="side === 'bottom'" aria-hidden="true" class="fd:mx-auto fd:mt-2 fd:block fd:h-1 fd:w-10 fd:shrink-0 fd:rounded-full fd:bg-ui-border" />
			<header v-if="!hideHeader" class="fd:flex fd:items-center fd:justify-between fd:gap-3 fd:border-b fd:border-ui-border fd:px-4 fd:py-3">
				<h1 :id="`${id}-title`" class="fd:text-theme-md fd:font-(--fd-ui-heading-weight) fd:text-ui-text">{{ title }}</h1>
				<IconButton icon="x" :label="__('Close')" size="sm" @click="open = false" />
			</header>
			<h1 v-else :id="`${id}-title`" class="fd:sr-only">{{ title }}</h1>
			<div class="fd:min-h-0 fd:flex-1 fd:relative fd:overflow-y-auto fd:overscroll-contain">
				<slot :close="() => (open = false)" />
			</div>
			<footer v-if="$slots.footer" class="fd:border-t fd:border-ui-border fd:px-4 fd:py-3">
				<slot name="footer" />
			</footer>
		</template>
	</dialog>
</template>
