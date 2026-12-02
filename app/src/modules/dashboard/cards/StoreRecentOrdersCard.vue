<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import { useSessionStore } from '@/stores/session';
import Badge from '@/ui/Badge.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import CardState from './CardState.vue';
import { money } from './shared';
import { STATUS_TONES, useStoreMetrics } from './store';

/** The latest orders of the period. The kit table turns into a list of cards on a narrow card. */
const props = defineProps<{ dateRange?: [Date, Date] }>();

const session = useSessionStore();
const { metrics, active, loading, error, currency } = useStoreMetrics(() => props.dateRange);

const columns: TableColumn[] = [
	{ key: 'number', label: __('Order') },
	{ key: 'customer_name', label: __('Customer') },
	{ key: 'status', label: __('Status') },
	{ key: 'total', label: __('Total'), align: 'right' },
];

const rows = computed(() =>
	(metrics.value.recent_orders ?? []).map((order) => ({
		...order,
		url: order.edit_url || `${session.urls.admin}admin.php?page=wc-orders&action=edit&id=${order.id}`,
	})),
);
</script>

<template>
	<CardState v-if="!active" state="empty" icon="store" :message="__('Activate WooCommerce to see the store metrics here.')" />
	<CardState v-else-if="error" state="error" />
	<Table v-else :columns="columns" :rows="rows" row-key="id" :loading="loading" :caption="__('Recent orders')">
		<template #cell-number="{ row }">
			<a :href="String(row.url)" class="font-medium text-gray-800 hover:text-ui-primary dark:text-white/90">#{{ row.number || row.id }}</a>
		</template>
		<template #cell-status="{ row }">
			<Badge :tone="STATUS_TONES[(row.status as { slug: string }).slug] ?? 'neutral'">{{ (row.status as { label: string }).label }}</Badge>
		</template>
		<template #cell-total="{ row }">{{ money(Number(row.total), currency) }}</template>
		<template #empty>
			<CardState state="empty" icon="cart" :message="__('No orders in this period.')" />
		</template>
	</Table>
</template>
