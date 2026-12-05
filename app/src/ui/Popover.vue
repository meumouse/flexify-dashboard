<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import { useAnchoredPopover } from '@/composables/useAnchoredPopover';
import { useMediaQuery } from '@/composables/useMediaQuery';
import { useModalDialog } from '@/composables/useModalDialog';

/**
 * Floating panel anchored to a trigger (menus, the notifications list, filters).
 *
 * The panel is a `popover="auto"`: it renders in the top layer, closes on a click outside and on
 * Escape, and is placed next to the trigger by CSS anchor positioning, flipping at the viewport edges
 * (see `useAnchoredPopover`). With `sheet`, phones get a bottom sheet instead — a modal `<dialog>`, like
 * the menus of a native app.
 *
 * The trigger is rendered by the `trigger` slot, which receives `toggle`, `close` and the ARIA
 * attributes to bind (`attrs`). The default slot receives `close`.
 */
const open = defineModel<boolean>('open', { default: false });

const props = withDefaults(
	defineProps<{
		/** Edge of the trigger the panel lines up with. */
		align?: 'start' | 'end';
		placement?: 'bottom' | 'top';
		/** Panel width (CSS length); the panel never gets wider than the viewport. */
		width?: string;
		/** Role of the panel: "dialog" for rich content, "menu" for Dropdown. */
		role?: 'dialog' | 'menu' | 'listbox';
		/** Accessible name of a dialog panel. */
		label?: string;
		/** On phones (viewport below 640px), open as a bottom sheet. */
		sheet?: boolean;
	}>(),
	{ align: 'end', placement: 'bottom', width: undefined, role: 'dialog', label: undefined, sheet: false },
);

const id = `fd-popover-${useId()}`;
const root = ref<HTMLElement | null>(null);
const panel = ref<HTMLElement | null>(null);
const dialog = ref<HTMLDialogElement | null>(null);

const phone = useMediaQuery('(max-width: 639px)');
const asSheet = computed(() => props.sheet && phone.value);

const floatingOpen = computed({
	get: () => open.value && !asSheet.value,
	set: (value: boolean) => (open.value = value),
});

const sheetOpen = computed({
	get: () => open.value && asSheet.value,
	set: (value: boolean) => (open.value = value),
});

const { justDismissed } = useAnchoredPopover(
	root,
	panel,
	floatingOpen,
	computed(() => ({ placement: props.placement, align: props.align })),
);

const { handlers } = useModalDialog(dialog, sheetOpen);

/*
 * A popover opened from script does not hand focus back when Escape closes it, and the panel's
 * content is gone with it: send focus back to the trigger instead of leaving it on <body>.
 */
watch(open, (value, previous) => {
	if (!value && previous && (!document.activeElement || document.activeElement === document.body)) {
		root.value?.querySelector<HTMLElement>('[aria-controls]')?.focus();
	}
});

function close(restoreFocus = false): void {
	open.value = false;

	if (restoreFocus) {
		root.value?.querySelector<HTMLElement>('[aria-controls]')?.focus();
	}
}

function toggle(): void {
	// The press on the trigger already dismissed an open panel; this click must not reopen it.
	open.value = open.value || justDismissed() ? false : true;
}

/** Attributes for the trigger control. */
const triggerAttrs = computed(() => ({
	'aria-expanded': open.value,
	'aria-controls': id,
	'aria-haspopup': props.role as 'dialog' | 'menu' | 'listbox',
}));
</script>

<template>
	<div ref="root" class="fd:relative fd:inline-flex">
		<slot name="trigger" :open="open" :toggle="toggle" :close="close" :attrs="triggerAttrs" />
		<div
			v-if="floatingOpen"
			:id="id"
			ref="panel"
			popover="auto"
			:role="role === 'dialog' ? 'dialog' : undefined"
			:aria-label="role === 'dialog' ? label : undefined"
			class="fd:max-w-[calc(100vw-1.5rem)] fd:overflow-visible fd:rounded-2xl fd:border fd:border-(--fd-ui-dropdown-border) fd:bg-(--fd-ui-dropdown-bg) fd:p-0 fd:text-ui-text fd:shadow-(--fd-ui-dropdown-shadow) fd:animate-fd-fade-in"
			:style="width ? { width } : undefined"
			data-fd-component="popover"
		>
			<slot :close="close" />
		</div>

		<dialog
			v-if="sheet"
			:id="asSheet ? id : undefined"
			ref="dialog"
			closedby="any"
			:aria-label="label"
			class="fd-dialog fd:m-0 fd:mt-auto fd:max-h-[85dvh] fd:w-full fd:max-w-full fd:flex-col fd:fixed fd:overflow-y-auto fd:overscroll-contain fd:rounded-t-2xl fd:border-0 fd:bg-(--fd-ui-dropdown-bg) fd:p-0 fd:pb-[env(safe-area-inset-bottom)] fd:text-ui-text fd:shadow-xl fd:open:flex fd:open:animate-fd-slide-up fd:backdrop:bg-(--fd-ui-modal-overlay)"
			data-fd-component="popover"
			data-fd-variant="sheet"
			v-on="handlers"
		>
			<template v-if="sheetOpen">
				<span aria-hidden="true" class="fd:mx-auto fd:mt-2 fd:block fd:h-1 fd:w-10 fd:shrink-0 fd:rounded-full fd:bg-ui-border" />
				<slot :close="close" />
			</template>
		</dialog>
	</div>
</template>
