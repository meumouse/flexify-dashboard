<script setup lang="ts">
import { useQuery, useQueryCache } from '@pinia/colada';
import { computed, reactive } from 'vue';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import Badge from '@/ui/Badge.vue';
import EmptyState from '@/ui/EmptyState.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Link from '@/ui/Link.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import Tabs from '@/ui/Tabs.vue';
import type { StockRow } from '@/shared/woo/types';
import ListPanel from '../components/ListPanel.vue';
import { useWooApi, withQuery } from '../api';
import { productName } from './productFormat';
import { wooKeys, type ListPage } from '../queries';
import { useGoBack, useRouteFilters } from '../shared/routeFilters';
import { useWooStore } from '../store';

/**
 * Stock at a glance, from WooCommerce's stock report: what is low, out or on backorder, with the
 * quantity changed in place. Variations are listed on their own, as the report does.
 */

const woo = useWooStore();
const { wc, analytics } = useWooApi();
const cache = useQueryCache();
const toasts = useToasts();
const goBack = useGoBack();

const { filters, setFilters } = useRouteFilters({ type: 'lowstock', page: 1, per_page: 25 });

const params = computed(() => ({ type: filters.value.type, page: filters.value.page, per_page: filters.value.per_page, orderby: 'stock_quantity', order: 'asc' }));
const report = useQuery<ListPage<StockRow>>({
	key: () => wooKeys.stock(params.value),
	query: () => analytics.requestPage<StockRow>(withQuery('reports/stock', params.value)),
	placeholderData: (previous) => previous,
});
const totals = useQuery<{ totals: Record<string, number> }>({ key: [...wooKeys.stockRoot, 'stats'], query: () => analytics.request('GET', 'reports/stock/stats') });

const count = (key: string) => totals.data.value?.totals?.[key];
const tabs = computed(() => [
	{ value: 'lowstock', label: __('Low stock'), badge: count('lowstock') },
	{ value: 'outofstock', label: __('Out of stock'), badge: count('outofstock') },
	{ value: 'onbackorder', label: __('On backorder'), badge: count('onbackorder') },
	{ value: 'instock', label: __('In stock'), badge: count('instock') },
	{ value: 'all', label: __('All'), badge: count('products') },
]);
const type = computed({ get: () => String(filters.value.type), set: (value: string) => setFilters({ type: value, page: 1 }) });

const columns = computed<TableColumn[]>(() => [
	{ key: 'name', label: __('Product') },
	{ key: 'sku', label: __('SKU'), hideOnMobile: true },
	{ key: 'stock_status', label: __('Status') },
	{ key: 'stock_quantity', label: __('Quantity'), align: 'right' },
]);

/** Quantities being typed, by row id, until they are saved. */
const drafts = reactive<Record<number, string>>({});
const saving = reactive<Record<number, boolean>>({});

function statusLabel(slug: string): string {
	return woo.stockStatuses.find((option) => option.value === slug)?.label ?? slug;
}

function tone(slug: string): 'success' | 'danger' | 'warning' | 'neutral' {
	return slug === 'instock' ? 'success' : slug === 'outofstock' ? 'danger' : slug === 'onbackorder' ? 'warning' : 'neutral';
}

async function saveQuantity(row: StockRow): Promise<void> {
	const value = drafts[row.id];

	if (value === undefined || value === '') {
		return;
	}

	saving[row.id] = true;

	try {
		const path = row.parent_id ? `products/${row.parent_id}/variations/${row.id}` : `products/${row.id}`;

		await wc.request('PUT', path, { manage_stock: true, stock_quantity: Number(value) });
		delete drafts[row.id];
		refreshQueries(cache, wooKeys.stockRoot, wooKeys.productsRoot, wooKeys.summary);
		toasts.success(sprintf(__('Stock of %s saved'), productName(row)));
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		saving[row.id] = false;
	}
}

const editUrl = (row: StockRow) => `#/product/${row.parent_id || row.id}`;
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
		<PageHeader :title="__('Stock')" :description="__('Products that need restocking, and the quantity changed on the spot.')" back @back="goBack('/')" />

		<ListPanel
			:busy="report.isLoading.value && !report.isPending.value"
			:total="report.data.value?.total ?? 0"
			:total-pages="report.data.value?.totalPages ?? 0"
			:page="Number(filters.page)"
			:per-page="Number(filters.per_page)"
			@update:page="setFilters({ page: $event })"
			@update:per-page="setFilters({ per_page: $event, page: 1 })"
		>
			<template #tabs>
				<Tabs v-model="type" :tabs="tabs" :label="__('Stock status')" />
			</template>

			<Table :columns="columns" :rows="report.data.value?.items ?? []" row-key="id" :loading="report.isPending.value" :error="report.error.value" :caption="__('Stock')">
				<template #cell-name="{ row }">
					<Link :href="editUrl(row)" class="fd:font-medium">{{ productName(row) }}</Link>
				</template>
				<template #cell-sku="{ row }">{{ row.sku || '—' }}</template>
				<template #cell-stock_status="{ row }">
					<Badge :tone="tone(row.stock_status)">{{ statusLabel(row.stock_status) }}</Badge>
				</template>
				<template #cell-stock_quantity="{ row }">
					<form class="fd:ms-auto fd:flex fd:max-w-44 fd:items-center fd:justify-end fd:gap-1" novalidate @submit.prevent="saveQuantity(row)">
						<Input
							:model-value="drafts[row.id] ?? (row.stock_quantity === null ? '' : String(row.stock_quantity))"
							type="number"
							step="1"
							size="sm"
							:aria-label="sprintf(__('Quantity of %s'), productName(row))"
							@update:model-value="drafts[row.id] = String($event)"
						/>
						<IconButton icon="check" type="submit" size="sm" variant="outline" :disabled="drafts[row.id] === undefined" :loading="saving[row.id]" :label="sprintf(__('Save the quantity of %s'), productName(row))" />
					</form>
				</template>
				<template #empty>
					<EmptyState icon="package" :title="__('Nothing here')" :description="__('No product is in this stock status.')" />
				</template>
			</Table>
		</ListPanel>
	</div>
</template>
