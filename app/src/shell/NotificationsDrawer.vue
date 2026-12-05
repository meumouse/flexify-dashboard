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
		<NotificationsList class="fd:p-4" :wp-notices="wpNotices" @dismiss-wp-notice="emit('dismissWpNotice', $event)" />
	</Drawer>

	<div
		v-else-if="floatingOpen"
		:id="id"
		ref="panel"
		popover="auto"
		role="dialog"
		:aria-labelledby="`${id}-title`"
		tabindex="-1"
		class="fd:flex fd:max-h-[min(36rem,calc(100dvh-6rem))] fd:w-[min(26rem,calc(100vw-1.5rem))] fd:flex-col fd:overflow-hidden fd:rounded-2xl fd:border fd:border-(--fd-ui-dropdown-border) fd:bg-(--fd-ui-dropdown-bg) fd:p-0 fd:text-ui-text fd:shadow-(--fd-ui-dropdown-shadow) fd:outline-none fd:animate-fd-fade-in fd:backdrop:bg-(--fd-ui-modal-overlay)"
		:class="anchor ? '' : 'fd:fixed fd:inset-auto fd:end-4 fd:top-20 fd:m-0'"
		data-fd-component="notifications-panel"
	>
		<header class="fd:flex fd:items-center fd:justify-between fd:gap-3 fd:border-b fd:border-ui-border fd:px-4 fd:py-3">
			<h2 :id="`${id}-title`" class="fd:text-theme-md fd:font-(--fd-ui-heading-weight) fd:text-ui-text">{{ __('Notifications') }}</h2>
			<IconButton icon="x" :label="__('Close')" size="sm" @click="open = false" />
		</header>
		<div class="fd:min-h-0 fd:flex-1 fd:relative fd:overflow-y-auto fd:overscroll-contain fd:p-4">
			<NotificationsList :wp-notices="wpNotices" @dismiss-wp-notice="emit('dismissWpNotice', $event)" />
		</div>
	</div>
</template>
