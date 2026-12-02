<script setup lang="ts">
import { computed, ref } from 'vue';
import { errorMessage } from '@/core/errors';
import { __, _n, sprintf } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Dropdown from '@/ui/Dropdown.vue';
import IconButton from '@/ui/IconButton.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { statusAfterDrop } from '@/shared/woo/board';
import type { Order, OrderStatusOption } from '@/shared/woo/types';
import { useOrders } from '../queries';
import { toneOf } from '../store';
import { customerName, itemsCount, relativeDate } from './orderFormat';
import { useOrderHelpers } from './useOrderHelpers';

/** One column of the orders board: the newest orders of a status, each a card that can be moved. */

const PER_COLUMN = 20;

const props = defineProps<{
	status: OrderStatusOption;
	/** Search and filters of the list. */
	params: Record<string, unknown>;
	count?: number;
	/** The card being dragged, anywhere on the board. */
	dragging: Order | null;
}>();

const emit = defineEmits<{ dragStart: [order: Order]; dragEnd: []; move: [order: Order, status: string]; open: [order: Order] }>();

const { price, statusItems } = useOrderHelpers();
const orders = useOrders(() => ({ ...props.params, status: props.status.value, per_page: PER_COLUMN, page: 1, orderby: 'date', order: 'desc' }));
const over = ref(false);

const rows = computed(() => orders.data.value?.items ?? []);
const total = computed(() => props.count ?? orders.data.value?.total ?? 0);
const accepts = computed(() => Boolean(props.dragging && statusAfterDrop(props.dragging.status, props.status.value)));

function onDragOver(event: DragEvent): void {
	if (accepts.value) {
		event.preventDefault();

		if (event.dataTransfer) {
			event.dataTransfer.dropEffect = 'move';
		}

		over.value = true;
	}
}

function onDragLeave(event: DragEvent): void {
	if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) {
		over.value = false;
	}
}

function onDrop(event: DragEvent): void {
	event.preventDefault();
	over.value = false;

	if (props.dragging && accepts.value) {
		emit('move', props.dragging, props.status.value);
	}
}

function onDragStart(event: DragEvent, order: Order): void {
	if (event.dataTransfer) {
		event.dataTransfer.effectAllowed = 'move';
		event.dataTransfer.setData('text/plain', String(order.id));
	}

	emit('dragStart', order);
}
</script>

<template>
	<section
		:aria-label="status.label"
		:class="[
			'flex w-[min(18rem,80vw)] shrink-0 snap-start flex-col rounded-2xl border bg-ui-surface-muted/50 transition-colors @3xl:w-80',
			over ? 'border-ui-primary bg-ui-primary/10' : 'border-ui-border',
			dragging && !accepts ? 'opacity-60' : '',
		]"
		@dragover="onDragOver"
		@dragleave="onDragLeave"
		@drop="onDrop"
	>
		<header class="flex items-center justify-between gap-2 px-4 py-3">
			<h3><Badge :tone="toneOf(status.color)">{{ status.label }}</Badge></h3>
			<span class="text-theme-xs font-medium tabular-nums text-ui-muted">{{ total.toLocaleString() }}</span>
		</header>
		<ul class="flex min-h-24 flex-col gap-3 px-3 pb-3">
			<template v-if="orders.isPending.value">
				<li v-for="index in 3" :key="index"><Skeleton height="6rem" rounded="card" /></li>
			</template>
			<li
				v-for="order in rows"
				v-else
				:key="order.id"
				draggable="true"
				:class="['cursor-grab rounded-xl border border-ui-border bg-(--fd-ui-card-bg) p-3 shadow-(--fd-ui-card-shadow) active:cursor-grabbing', dragging?.id === order.id ? 'opacity-40' : '']"
				@dragstart="onDragStart($event, order)"
				@dragend="emit('dragEnd')"
			>
				<div class="flex items-start justify-between gap-2">
					<button type="button" class="min-h-11 min-w-0 text-left text-theme-sm font-semibold text-ui-text hover:text-ui-primary" @click="emit('open', order)">
						#{{ order.number }}
						<span class="block truncate text-theme-xs font-normal text-ui-muted">{{ customerName(order) }}</span>
					</button>
					<Dropdown :items="statusItems(order.status)" :label="sprintf(__('Move order #%s'), order.number)" sheet @select="emit('move', order, $event)">
						<template #trigger="{ toggle, attrs }">
							<IconButton icon="dots-horizontal" :label="sprintf(__('Move order #%s'), order.number)" v-bind="attrs" @click="toggle" />
						</template>
					</Dropdown>
				</div>
				<div class="mt-2 flex items-center justify-between gap-2 text-theme-xs text-ui-muted">
					<span>{{ relativeDate(order.date_created) }} · {{ sprintf(_n('%d item', '%d items', itemsCount(order)), itemsCount(order)) }}</span>
					<span class="text-theme-sm font-semibold text-ui-text">{{ price(order.total, order) }}</span>
				</div>
			</li>
			<!-- A failed load is not an empty column. -->
			<li v-if="!orders.isPending.value && !rows.length && orders.error.value" class="py-6 text-center text-theme-xs text-ui-danger" role="alert">{{ errorMessage(orders.error.value) }}</li>
			<li v-else-if="!orders.isPending.value && !rows.length" class="py-6 text-center text-theme-xs text-ui-muted">{{ __('No orders here') }}</li>
			<li v-if="(orders.data.value?.total ?? 0) > rows.length" class="text-center text-theme-xs text-ui-muted">{{ sprintf(__('Showing the newest %d'), rows.length) }}</li>
		</ul>
	</section>
</template>
