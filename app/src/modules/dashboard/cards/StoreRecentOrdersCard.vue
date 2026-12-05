<script setup lang="ts">
import { computed } from 'vue';
import { htmlToText } from '@/core/html';
import { _n, __, sprintf } from '@/core/i18n';
import { useSessionStore } from '@/stores/session';
import Badge from '@/ui/Badge.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import Icon from '@/ui/icons/Icon.vue';
import CardState from './CardState.vue';
import { money } from './shared';
import { STATUS_TONES, useStoreMetrics, type StoreMetrics } from './store';

/**
 * The latest orders of the period (TailAdmin's "Recent Orders"): each one shown by its first
 * product's picture and name, with the product's category, the order number, the customer, the
 * status and the total. The kit table turns into a list of cards on a narrow card.
 */
const props = defineProps<{ dateRange?: [Date, Date] }>();

type Order = NonNullable<StoreMetrics['recent_orders']>[number] & { url: string };

const session = useSessionStore();
const { metrics, active, loading, error, currency } = useStoreMetrics(() => props.dateRange);

const columns: TableColumn[] = [
	{ key: 'product', label: __('Products') },
	{ key: 'category', label: __('Category'), hideOnMobile: true },
	{ key: 'number', label: __('Order') },
	{ key: 'customer_name', label: __('Customer') },
	{ key: 'status', label: __('Status') },
	{ key: 'total', label: __('Total'), align: 'right' },
];

const rows = computed<Order[]>(() =>
	(metrics.value.recent_orders ?? []).map((order) => ({
		...order,
		url: order.edit_url || `${session.urls.admin}admin.php?page=wc-orders&action=edit&id=${order.id}`,
	})),
);

const order = (row: Record<string, unknown>) => row as Order;
</script>

<template>
	<CardState v-if="!active" state="empty" icon="store" :message="__('Activate WooCommerce to see the store metrics here.')" />
	<CardState v-else-if="error" state="error" />
	<Table v-else plain :columns="columns" :rows="rows" row-key="id" :loading="loading" :caption="__('Recent orders')">
		<template #cell-product="{ row }">
			<span class="fd:flex fd:min-w-0 fd:items-center fd:gap-3 fd:text-left">
				<span class="fd:flex fd:size-12 fd:shrink-0 fd:items-center fd:justify-center fd:overflow-hidden fd:rounded-lg fd:bg-gray-100 fd:dark:bg-gray-800">
					<img v-if="order(row).product?.image" :src="order(row).product!.image" alt="" class="fd:size-full fd:object-cover" loading="lazy" width="48" height="48" />
					<Icon v-else icon="package" :size="20" class="fd:text-gray-400" />
				</span>
				<span class="fd:min-w-0">
					<span class="fd:block fd:truncate fd:text-theme-sm fd:font-medium fd:text-gray-800 fd:dark:text-white/90">{{ htmlToText(order(row).product?.name ?? '') }}</span>
					<span v-if="order(row).items" class="fd:block fd:text-theme-xs fd:text-gray-500 fd:dark:text-gray-400">
						{{ sprintf(_n('%s item', '%s items', order(row).items!), order(row).items!.toLocaleString()) }}
					</span>
				</span>
			</span>
		</template>
		<template #cell-category="{ row }">
			<span class="fd:text-gray-500 fd:dark:text-gray-400">{{ htmlToText(order(row).category ?? order(row).product?.category ?? '') }}</span>
		</template>
		<template #cell-number="{ row }">
			<a :href="order(row).url" class="fd:font-medium fd:text-gray-800 fd:hover:text-ui-primary fd:dark:text-white/90">#{{ order(row).number || order(row).id }}</a>
		</template>
		<template #cell-customer_name="{ row }">
			<span class="fd:text-gray-500 fd:dark:text-gray-400">{{ order(row).customer_name }}</span>
		</template>
		<template #cell-status="{ row }">
			<Badge :tone="STATUS_TONES[order(row).status.slug] ?? 'neutral'">{{ order(row).status.label }}</Badge>
		</template>
		<template #cell-total="{ row }">
			<span class="fd:font-medium fd:text-gray-800 fd:dark:text-white/90">{{ money(Number(order(row).total), currency) }}</span>
		</template>
		<template #empty>
			<CardState state="empty" icon="cart" :message="__('No orders in this period.')" />
		</template>
	</Table>
</template>
