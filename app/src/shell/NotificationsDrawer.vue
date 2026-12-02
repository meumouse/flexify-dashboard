<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue';
import { __ } from '@/core/i18n';
import { useAnchoredPopover } from '@/composables/useAnchoredPopover';
import { useMediaQuery } from '@/composables/useMediaQuery';
import Drawer from '@/ui/Drawer.vue';
import IconButton from '@/ui/IconButton.vue';
import NotificationsList from './NotificationsList.vue';
import type { WpNotice } from './useNotices';

/**
 * Where the notifications open. On wider screens, a panel right under the bell in the top bar: a
 * `popover="auto"` in the top layer, over the same backdrop as the modals, that closes on a click
 * outside and on Escape. On a phone (the shell's own breakpoint), a panel that slides in from the side.
 */
const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{
	wpNotices: WpNotice[];
	/** The control the panel hangs from (the bell); without it the panel opens in the corner. */
	anchor?: HTMLElement | null;
}>();
const emit = defineEmits<{ dismissWpNotice: [id: string] }>();

const id = `fd-notifications-${useId()}`;
const phone = useMediaQuery('(max-width: 639px)');
const panel = ref<HTMLElement | null>(null);

const floatingOpen = computed({
	get: () => open.value && !phone.value,
	set: (value: boolean) => (open.value = value),
});
const drawerOpen = computed({
	get: () => open.value && phone.value,
	set: (value: boolean) => (open.value = value),
});

const { justDismissed } = useAnchoredPopover(
	computed(() => props.anchor ?? null),
	panel,
	floatingOpen,
	{ placement: 'bottom', align: 'end' },
);

/* Keyboard users land in the panel when it opens, and back on the bell when it closes. */
watch(panel, async (element) => {
	if (element) {
		await nextTick();
		element.focus({ preventScroll: true });
	}
});

watch(floatingOpen, (value, previous) => {
	if (!value && previous && (!document.activeElement || document.activeElement === document.body)) {
		props.anchor?.focus();
	}
});

/** For the bell: the press that light-dismissed an open panel must not reopen it. */
function toggle(): void {
	open.value = open.value || justDismissed() ? false : true;
}

defineExpose({ toggle });
</script>

<template>
	<Drawer v-if="phone" v-model:open="drawerOpen" :title="__('Notifications')" side="right" width="min(28rem, 92vw)">
		<NotificationsList class="p-4" :wp-notices="wpNotices" @dismiss-wp-notice="emit('dismissWpNotice', $event)" />
	</Drawer>

	<div
		v-else-if="floatingOpen"
		:id="id"
		ref="panel"
		popover="auto"
		role="dialog"
		:aria-labelledby="`${id}-title`"
		tabindex="-1"
		class="flex max-h-[min(36rem,calc(100dvh-6rem))] w-[min(26rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-(--fd-ui-dropdown-border) bg-(--fd-ui-dropdown-bg) p-0 text-ui-text shadow-(--fd-ui-dropdown-shadow) outline-none animate-fd-fade-in backdrop:bg-(--fd-ui-modal-overlay)"
		:class="anchor ? '' : 'fixed inset-auto end-4 top-20 m-0'"
		data-fd-component="notifications-panel"
	>
		<header class="flex items-center justify-between gap-3 border-b border-ui-border px-4 py-3">
			<h2 :id="`${id}-title`" class="text-theme-md font-(--fd-ui-heading-weight) text-ui-text">{{ __('Notifications') }}</h2>
			<IconButton icon="x" :label="__('Close')" size="sm" @click="open = false" />
		</header>
		<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
			<NotificationsList :wp-notices="wpNotices" @dismiss-wp-notice="emit('dismissWpNotice', $event)" />
		</div>
	</div>
</template>
