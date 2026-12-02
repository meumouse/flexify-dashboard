<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import IconButton from './IconButton.vue';
import { useModalDialog } from '@/composables/useModalDialog';
import { __ } from '@/core/i18n';

/**
 * Modal dialog: a native `<dialog>` opened with `showModal()`. Centred on wider screens; on phones a
 * bottom sheet (full width, rounded top, clear of the home indicator).
 *
 * The browser makes the page inert, keeps focus inside, closes on Escape and the back gesture and
 * returns focus to the control that opened it. `persistent` keeps it open until one of its own
 * controls closes it — for a form whose changes would be lost; with `closable` as well, the X is
 * still one of those controls. `blur` blurs the page behind, for a dialog that is the one task.
 *
 * Slots: default (body), `footer` (actions, right-aligned). Put `autofocus` on the field or button
 * that should receive focus; in a destructive confirmation, on the safe action.
 */
const open = defineModel<boolean>('open', { default: false });

const props = withDefaults(
	defineProps<{
		/** Visible title and accessible name. */
		title: string;
		/** Line under the title, read as the dialog's description. */
		description?: string;
		size?: 'sm' | 'md' | 'lg';
		/** Ignore Escape and clicks outside: only the dialog's own controls close it. */
		persistent?: boolean;
		/** Keep the X on a persistent dialog, so it closes there and nowhere else. */
		closable?: boolean;
		/** Blur the page behind the backdrop. */
		blur?: boolean;
	}>(),
	{ description: '', size: 'md', persistent: false, closable: false, blur: false },
);

const id = `fd-modal-${useId()}`;
const dialog = ref<HTMLDialogElement | null>(null);
const { handlers } = useModalDialog(
	dialog,
	open,
	computed(() => !props.persistent),
);

const widths = { sm: 'sm:max-w-sm', md: 'sm:max-w-lg', lg: 'sm:max-w-3xl' } as const;
</script>

<template>
	<dialog
		ref="dialog"
		:closedby="persistent ? 'none' : 'any'"
		:aria-labelledby="`${id}-title`"
		:aria-describedby="description ? `${id}-description` : undefined"
		:class="[
			'fd-dialog m-0 mt-auto max-h-[92dvh] w-full max-w-full flex-col overflow-hidden border-0 bg-(--fd-ui-modal-bg) p-0 text-ui-text shadow-xl open:flex open:animate-fd-slide-up backdrop:bg-(--fd-ui-modal-overlay)',
			'rounded-t-2xl pb-[env(safe-area-inset-bottom)] sm:m-auto sm:max-h-[90vh] sm:rounded-2xl sm:pb-0',
			widths[size],
			blur ? 'backdrop:backdrop-blur-sm' : '',
		]"
		data-fd-component="modal"
		v-on="handlers"
	>
		<template v-if="open">
			<span aria-hidden="true" class="mx-auto mt-2 block h-1 w-10 shrink-0 rounded-full bg-ui-border sm:hidden" />
			<header class="flex items-start justify-between gap-4 p-5 pb-3">
				<div>
					<!-- Level 1: a modal dialog is a document of its own while it is open. -->
					<h1 :id="`${id}-title`" class="text-theme-lg font-(--fd-ui-heading-weight) text-ui-text">{{ title }}</h1>
					<p v-if="description" :id="`${id}-description`" class="mt-1 text-theme-sm text-ui-muted">{{ description }}</p>
				</div>
				<IconButton v-if="!persistent || closable" icon="x" :label="__('Close')" size="sm" class="-m-1" @click="open = false" />
			</header>
			<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5"><slot /></div>
			<footer v-if="$slots.footer" class="flex flex-wrap justify-end gap-2 border-t border-ui-border px-5 py-4">
				<slot name="footer" />
			</footer>
		</template>
	</dialog>
</template>
