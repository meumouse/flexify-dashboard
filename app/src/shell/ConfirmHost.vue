<script setup lang="ts">
import { computed } from 'vue';
import { useConfirmStore } from '@/composables/useConfirm';
import ConfirmDialog from '@/ui/ConfirmDialog.vue';

/**
 * Draws the confirmation `useConfirm()` asked for. One per screen, inside PageShell.
 *
 * Closing the dialog any other way than the confirm button (Cancel, Escape, the backdrop) answers
 * "no", so the promise a screen awaits always settles.
 */
const store = useConfirmStore();

const open = computed({
	get: () => store.pending !== null,
	set: (value: boolean) => {
		if (!value) {
			store.answer(false);
		}
	},
});
</script>

<template>
	<ConfirmDialog
		v-model:open="open"
		:title="store.pending?.title ?? ''"
		:message="store.pending?.message"
		:confirm-label="store.pending?.confirmLabel"
		:danger="store.pending?.danger"
		@confirm="store.answer(true)"
	/>
</template>
