<script setup lang="ts">
import { computed, ref } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { __, sprintf } from '@/core/i18n';
import { boardColumns } from '@/shared/woo/board';
import type { Order } from '@/shared/woo/types';
import { useUpdateOrder } from '../queries';
import { useWooStore } from '../store';
import OrdersBoardColumn from './OrdersBoardColumn.vue';

/**
 * The orders as a board: a column per status that still moves, a card per order, and moving a card
 * is changing the status.
 *
 * Dragging is the quick way; every card also has a menu with the same moves, which is the way for a
 * keyboard, a screen reader and a phone, where dragging scrolls. The columns scroll sideways inside
 * the board, never the page.
 */
const props = defineProps<{
	/** The search and filters of the list, without status or paging: each column pages itself. */
	params: Record<string, unknown>;
	counts: Record<string, number | undefined>;
}>();

const emit = defineEmits<{ open: [order: Order] }>();

const woo = useWooStore();
const confirm = useConfirm();
const toasts = useToasts();
const update = useUpdateOrder();
const dragging = ref<Order | null>(null);

const columns = computed(() => boardColumns(woo.data.order_statuses));

async function move(order: Order, target: string): Promise<void> {
	dragging.value = null;

	if (target === order.status) {
		return;
	}

	const label = woo.orderStatus(target).label;

	// A status change can email the customer, so it is asked, not assumed.
	const confirmed = await confirm({
		title: sprintf(__('Move order #%1$s to %2$s?'), order.number, label),
		message: __('WooCommerce may email the customer about the new status.'),
		confirmLabel: __('Move'),
	});

	if (confirmed) {
		await update.mutateAsync({ id: order.id, data: { status: target } });
		toasts.success(sprintf(__('Order #%1$s is now %2$s'), order.number, label));
	}
}
</script>

<template>
	<div class="fd:flex fd:snap-x fd:gap-4 fd:relative fd:overflow-x-auto fd:p-4 fd:@3xl:p-5" :aria-label="__('Orders board')" role="group" data-fd-component="orders-board">
		<OrdersBoardColumn
			v-for="status in columns"
			:key="status.value"
			:status="status"
			:params="props.params"
			:count="counts[status.value]"
			:dragging="dragging"
			@drag-start="dragging = $event"
			@drag-end="dragging = null"
			@move="move"
			@open="emit('open', $event)"
		/>
	</div>
</template>
