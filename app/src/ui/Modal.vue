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

const widths = { sm: 'fd:sm:max-w-sm', md: 'fd:sm:max-w-lg', lg: 'fd:sm:max-w-3xl' } as const;
</script>

<template>
	<dialog
		ref="dialog"
		:closedby="persistent ? 'none' : 'any'"
		:aria-labelledby="`${id}-title`"
		:aria-describedby="description ? `${id}-description` : undefined"
		:class="[
			'fd-dialog fd:m-0 fd:mt-auto fd:max-h-[92dvh] fd:w-full fd:max-w-full fd:flex-col fd:overflow-hidden fd:border-0 fd:bg-(--fd-ui-modal-bg) fd:p-0 fd:text-ui-text fd:shadow-xl fd:open:flex fd:open:animate-fd-slide-up fd:backdrop:bg-(--fd-ui-modal-overlay)',
			'fd:rounded-t-2xl fd:pb-[env(safe-area-inset-bottom)] fd:sm:m-auto fd:sm:max-h-[90vh] fd:sm:rounded-2xl fd:sm:pb-0',
			widths[size],
			blur ? 'fd:backdrop:backdrop-blur-sm' : '',
		]"
		data-fd-component="modal"
		v-on="handlers"
	>
		<template v-if="open">
			<span aria-hidden="true" class="fd:mx-auto fd:mt-2 fd:block fd:h-1 fd:w-10 fd:shrink-0 fd:rounded-full fd:bg-ui-border fd:sm:hidden" />
			<header class="fd:flex fd:items-start fd:justify-between fd:gap-4 fd:p-5 fd:pb-3">
				<div>
					<!-- Level 1: a modal dialog is a document of its own while it is open. -->
					<h1 :id="`${id}-title`" class="fd:text-theme-lg fd:font-(--fd-ui-heading-weight) fd:text-ui-text">{{ title }}</h1>
					<p v-if="description" :id="`${id}-description`" class="fd:mt-1 fd:text-theme-sm fd:text-ui-muted">{{ description }}</p>
				</div>
				<IconButton v-if="!persistent || closable" icon="x" :label="__('Close')" size="sm" class="fd:-m-1" @click="open = false" />
			</header>
			<div class="fd:min-h-0 fd:flex-1 fd:relative fd:overflow-y-auto fd:overscroll-contain fd:px-5 fd:pb-5"><slot /></div>
			<footer v-if="$slots.footer" class="fd:flex fd:flex-wrap fd:justify-end fd:gap-2 fd:border-t fd:border-ui-border fd:px-5 fd:py-4">
				<slot name="footer" />
			</footer>
		</template>
	</dialog>
</template>
