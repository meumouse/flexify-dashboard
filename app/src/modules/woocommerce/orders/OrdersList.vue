<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { __, _n, sprintf } from '@/core/i18n';
import Avatar from '@/ui/Avatar.vue';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Checkbox from '@/ui/Checkbox.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import Icon from '@/ui/icons/Icon.vue';
import IconButton from '@/ui/IconButton.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Segmented from '@/ui/Segmented.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import Tabs from '@/ui/Tabs.vue';
import type { Order } from '@/shared/woo/types';
import { activeOrderFilters, cleanOrderFilters, orderFilterDefaults, orderFilterKey, orderFilterParams } from '@/shared/woo/orderFilters';
import ListPanel, { type ActiveFilter } from '../components/ListPanel.vue';
import SearchField from '../components/SearchField.vue';
import StatStrip, { type StatItem } from '../components/StatStrip.vue';
import { useOrderColumns, useOrders, useOrdersBulk, useOrdersSummary } from '../queries';
import { useRouteFilters } from '../shared/routeFilters';
import { useHiddenColumns } from '../shared/useHiddenColumns';
import { useWooStore } from '../store';
import OrderPreview from './OrderPreview.vue';
import OrdersBoard from './OrdersBoard.vue';
import { customerName, dateRange, formatDate, itemsCount, ordersCsv, relativeDate, shippingSummary, totalRefunded } from './orderFormat';
import { useOrderHelpers } from './useOrderHelpers';

/**
 * The orders: counters and the revenue of a period, status tabs, search and filters (kept in the
 * address), a list or a board, a quick preview, bulk actions and a CSV of what is on screen. The
 * counters refresh every minute and announce orders that arrived meanwhile.
 */

const DEFAULT_FILTERS = {
	status: 'any',
	search: '',
	date: '',
	payment_method: '',
	created_via: '',
	origin: '',
	subscription: '',
	customer: '',
	customer_name: '',
	period: '30',
	page: 1,
	per_page: 20,
	orderby: 'date',
	order: 'desc',
	view: 'list',
};

/** The list's own filters, plus one per filter an extension described (`shared/woo/orderFilters`). */
type Filters = typeof DEFAULT_FILTERS & Record<string, string | number>;

const POLL_INTERVAL = 60_000;

/** Columns the user may hide; the order and its customer always show. */
const TOGGLEABLE_COLUMNS = ['status', 'items', 'total', 'payment', 'shipping', 'date'];
/** What the table calls a column another plugin added: its key is the plugin's to choose, and one called `status` would take our cell. */
const PLUGIN_COLUMN = 'plugin-';

const woo = useWooStore();
const router = useRouter();
const confirm = useConfirm();
const toasts = useToasts();
const { price, classicUrl, statusItems, statusLabel, statusTone } = useOrderHelpers();
const extensionFilters = cleanOrderFilters(woo.data.order_filters);
const { filters, setFilters } = useRouteFilters<Filters>({ ...DEFAULT_FILTERS, ...orderFilterDefaults(extensionFilters) });
const { hidden, toggle: toggleColumn } = useHiddenColumns('fd-orders-hidden-columns', (key) => TOGGLEABLE_COLUMNS.includes(key) || key.startsWith(PLUGIN_COLUMN));

const selected = ref<number[]>([]);
const preview = ref<Order | null>(null);
const previewOpen = ref(false);
const seenTotal = ref<number | null>(null);

const periodDays = computed(() => Number(filters.value.period) || 30);
const summaryParams = computed(() => {
	const to = new Date();
	const from = new Date();

	from.setDate(from.getDate() - (periodDays.value - 1));

	const iso = (date: Date) => date.toISOString().slice(0, 10);

	return { date_from: iso(from), date_to: iso(to) };
});

/** The search and the filters, without status or paging: what the board takes. */
const searchParams = computed(() => ({
	search: filters.value.search,
	customer: filters.value.customer,
	fd_payment_method: filters.value.payment_method,
	fd_created_via: filters.value.created_via,
	fd_origin: filters.value.origin,
	fd_subscription_relation: filters.value.subscription,
	...orderFilterParams(extensionFilters, filters.value),
	...dateRange(filters.value.date),
}));

const listParams = computed(() => ({
	...searchParams.value,
	page: filters.value.page,
	per_page: filters.value.per_page,
	status: filters.value.status,
	orderby: filters.value.orderby,
	order: filters.value.order,
}));

const board = computed(() => filters.value.view === 'board');
const orders = useOrders(() => (board.value ? { ...listParams.value, per_page: 1 } : listParams.value));
const summaryQuery = useOrdersSummary(summaryParams);
const bulk = useOrdersBulk();

const rows = computed(() => orders.data.value?.items ?? []);
// The board has no columns to add to.
const pluginColumns = useOrderColumns(() => (board.value ? [] : rows.value.map((order) => order.id)));
const summary = computed(() => summaryQuery.data.value);
const isTrash = computed(() => filters.value.status === 'trash');
const firstLoad = computed(() => orders.isPending.value);
const hasActiveFilters = computed(() => {
	const value = filters.value;

	return Boolean(value.search || value.date || value.payment_method || value.created_via || value.origin || value.subscription || value.customer || activeOrderFilters(extensionFilters, value).length);
});

// The counters double as the poll for new orders.
let poll: number | undefined;

onMounted(() => {
	poll = window.setInterval(() => void summaryQuery.refetch(), POLL_INTERVAL);
});
onBeforeUnmount(() => window.clearInterval(poll));

// The first total seen is the baseline; anything above it arrived while the user was here.
watch(
	() => summary.value?.total,
	(total) => {
		if (total !== undefined && seenTotal.value === null) {
			seenTotal.value = total;
		}
	},
	{ immediate: true },
);

const newOrders = computed(() => {
	const total = summary.value?.total;

	return total !== undefined && seenTotal.value !== null && total > seenTotal.value ? total - seenTotal.value : 0;
});

function applyFilters(patch: Partial<Filters>): void {
	selected.value = [];
	setFilters({ ...patch, page: 1 });
}

function refresh(): void {
	selected.value = [];
	void orders.refetch();
	void summaryQuery.refetch();
	void pluginColumns.refetch();
}

function showNewOrders(): void {
	seenTotal.value = summary.value?.total ?? null;
	applyFilters({ status: 'any' });
	refresh();
}

const statusTabs = computed(() => {
	const counts = summary.value?.counts ?? {};
	const tabs: { value: string; label: string; badge?: number }[] = [{ value: 'any', label: __('All'), badge: summary.value?.total }];

	// Every registered status is a tab, with or without orders: a status another plugin added has to
	// be reachable before its first order. The checkout draft is not one a merchant files orders
	// under, so it only shows while there is a draft to look at.
	woo.data.order_statuses.forEach((status) => {
		const count = counts[status.value];

		if (status.value !== 'checkout-draft' || (count ?? 0) > 0 || filters.value.status === status.value) {
			tabs.push({ value: status.value, label: status.label, badge: count });
		}
	});

	if ((counts.trash ?? 0) > 0 || filters.value.status === 'trash') {
		tabs.push({ value: 'trash', label: __('Trash'), badge: counts.trash });
	}

	return tabs;
});

const statusTab = computed({ get: () => filters.value.status, set: (status: string) => applyFilters({ status }) });
const period = computed({ get: () => filters.value.period, set: (value: string) => setFilters({ period: value }) });

const statItems = computed<StatItem[]>(() => {
	const counts = summary.value?.counts ?? {};
	const current = filters.value.status;

	return [
		{ key: 'pending', label: woo.orderStatus('pending').label || __('Pending payment'), value: (counts.pending ?? 0).toLocaleString(), tone: counts.pending ? 'warning' : 'default', clickable: true, active: current === 'pending' },
		{ key: 'processing', label: woo.orderStatus('processing').label || __('Processing'), value: (counts.processing ?? 0).toLocaleString(), tone: 'info', clickable: true, active: current === 'processing' },
		{ key: 'on-hold', label: woo.orderStatus('on-hold').label || __('On hold'), value: (counts['on-hold'] ?? 0).toLocaleString(), clickable: true, active: current === 'on-hold' },
		{
			key: 'revenue',
			label: sprintf(__('Net revenue (%s days)'), filters.value.period),
			value: woo.price(summary.value?.period?.net_revenue ?? 0),
			hint: sprintf(_n('%s order', '%s orders', summary.value?.period?.orders_count ?? 0), (summary.value?.period?.orders_count ?? 0).toLocaleString()),
			tone: 'success',
		},
	];
});

function selectStat(item: StatItem): void {
	applyFilters({ status: filters.value.status === item.key ? 'any' : item.key, view: 'list' });
}

async function runBulk(action: string, value?: unknown, ids: number[] = selected.value): Promise<void> {
	if (!ids.length) {
		return;
	}

	const result = await bulk.mutateAsync({ ids, action, value });
	const { updated = [], failed = [] } = result ?? {};

	if (updated.length) {
		toasts.success(
			action === 'trash'
				? sprintf(_n('%d order moved to the trash', '%d orders moved to the trash', updated.length), updated.length)
				: sprintf(_n('%d order updated', '%d orders updated', updated.length), updated.length),
		);
	}

	if (failed.length) {
		toasts.error(failed[0]?.message || '', { title: sprintf(_n('%d order could not be updated', '%d orders could not be updated', failed.length), failed.length) });
	}

	refresh();
}

async function confirmDelete(action: 'trash' | 'delete', ids: number[] = selected.value): Promise<void> {
	const permanent = action === 'delete';
	const confirmed = await confirm({
		title: permanent ? __('Delete permanently?') : __('Move to trash?'),
		message: permanent
			? sprintf(_n('%d order will be permanently deleted. This action cannot be undone.', '%d orders will be permanently deleted. This action cannot be undone.', ids.length), ids.length)
			: sprintf(_n('%d order will be moved to the trash.', '%d orders will be moved to the trash.', ids.length), ids.length),
		confirmLabel: permanent ? __('Delete permanently') : __('Move to trash'),
		danger: true,
	});

	if (confirmed) {
		await runBulk(action, undefined, ids);
	}
}

function openPreview(order: Order): void {
	preview.value = order;
	previewOpen.value = true;
}

const openDetails = (order: Order) => router.push(`/order/${order.id}`);

function rowActions(order: Order): DropdownItem[] {
	if (order.status === 'trash') {
		return [
			{ id: 'restore', label: __('Restore'), icon: 'undo' },
			{ id: 'sep', label: '', separator: true },
			{ id: 'delete', label: __('Delete permanently'), icon: 'trash', danger: true },
		];
	}

	return [
		{ id: 'details', label: __('View details'), icon: 'receipt', to: `/order/${order.id}` },
		...(order.customer_id ? [{ id: 'customer', label: __('Orders from this customer'), icon: 'user' }] : []),
		{ id: 'preview', label: __('Quick preview'), icon: 'eye' },
		{ id: 'sep-status', label: '', separator: true },
		...statusItems(order.status).map((item) => ({ ...item, id: `status:${item.id}`, label: sprintf(__('Mark as %s'), item.label) })),
		{ id: 'sep', label: '', separator: true },
		{ id: 'classic', label: __('Open in classic editor'), icon: 'arrow-up-right', href: classicUrl(order.id) },
		...(woo.can('delete_shop_orders') ? [{ id: 'trash', label: __('Move to trash'), icon: 'trash', danger: true }] : []),
	];
}

function onRowAction(order: Order, id: string): void {
	if (id.startsWith('status:')) {
		void runBulk('status', id.slice(7), [order.id]);
		return;
	}

	const actions: Record<string, () => unknown> = {
		restore: () => runBulk('restore', undefined, [order.id]),
		delete: () => confirmDelete('delete', [order.id]),
		customer: () => applyFilters({ customer: String(order.customer_id), customer_name: customerName(order) }),
		preview: () => openPreview(order),
		trash: () => confirmDelete('trash', [order.id]),
	};

	void actions[id]?.();
}

/** A CSV of what is on screen, or of the selected rows. */
function exportCsv(): void {
	const exported = rows.value.filter((order) => !selected.value.length || selected.value.includes(order.id));
	const link = document.createElement('a');

	link.href = URL.createObjectURL(new Blob([ordersCsv(exported, statusLabel)], { type: 'text/csv;charset=utf-8' }));
	link.download = `orders-${new Date().toISOString().slice(0, 10)}.csv`;
	link.click();
	URL.revokeObjectURL(link.href);
}

/** The columns other plugins added to WooCommerce's list. */
const extraColumns = computed(() => (pluginColumns.data.value?.columns ?? []).map((column) => ({ ...column, slot: `${PLUGIN_COLUMN}${column.key}` })));

const extraCell = (order: Order, key: string) => pluginColumns.data.value?.cells[order.id]?.[key];

const allColumns = computed<TableColumn[]>(() => [
	{ key: 'select', label: __('Select'), srOnly: true },
	{ key: 'order', label: __('Order') },
	{ key: 'customer', label: __('Customer') },
	{ key: 'status', label: __('Status') },
	{ key: 'items', label: __('Items'), align: 'center', hideOnMobile: true },
	{ key: 'total', label: __('Total'), align: 'right' },
	{ key: 'payment', label: __('Payment'), hideOnMobile: true },
	{ key: 'shipping', label: __('Shipping'), hideOnMobile: true },
	...extraColumns.value.map((column) => ({ key: column.slot, label: column.label })),
	{ key: 'date', label: __('Date') },
	{ key: 'actions', label: __('Actions'), srOnly: true, align: 'right' },
]);

const columns = computed(() => allColumns.value.filter((column) => !hidden.value.includes(column.key)));

const columnItems = computed<DropdownItem[]>(() =>
	allColumns.value
		.filter((column) => TOGGLEABLE_COLUMNS.includes(column.key) || column.key.startsWith(PLUGIN_COLUMN))
		.map((column) => ({ id: column.key, label: column.label, icon: hidden.value.includes(column.key) ? 'minus' : 'check' })),
);

const pageLinks = computed<DropdownItem[]>(() => [
	{ id: 'export', label: __('Export current page (CSV)'), icon: 'arrow-in-down-square-half' },
	{ id: 'sep', label: '', separator: true },
	{ id: 'new-classic', label: __('Add order in classic screen'), icon: 'arrow-up-right', href: woo.data.urls.new_order },
	{ id: 'customers', label: __('Customers'), icon: 'user', href: `${woo.data.urls.users ?? ''}?role=customer` },
	{ id: 'settings', label: __('WooCommerce settings'), icon: 'cog', href: woo.data.urls.settings },
	{ id: 'classic', label: __('Classic orders screen'), icon: 'arrow-up-right', href: woo.data.urls.classic_orders },
]);

const sortOptions = [
	{ value: 'date:desc', label: __('Newest first') },
	{ value: 'date:asc', label: __('Oldest first') },
	{ value: 'id:desc', label: __('Order number, high to low') },
	{ value: 'id:asc', label: __('Order number, low to high') },
];

const sort = computed({
	get: () => `${filters.value.orderby}:${filters.value.order}`,
	set: (value: string) => {
		const [orderby, order] = value.split(':');

		applyFilters({ orderby, order });
	},
});

const paymentOptions = computed(() => woo.data.payment_gateways.map((gateway) => ({ value: gateway.value, label: gateway.label })));
const dateOptions = [
	{ value: 'today', label: __('Today') },
	{ value: '7', label: __('Last 7 days') },
	{ value: '30', label: __('Last 30 days') },
	{ value: 'month', label: __('This month') },
	{ value: '90', label: __('Last 90 days') },
	{ value: 'year', label: __('This year') },
];
const createdViaOptions = [
	{ value: 'checkout', label: __('Classic checkout') },
	{ value: 'store-api', label: __('Block checkout') },
	{ value: 'admin', label: __('Created in admin') },
	{ value: 'rest-api', label: __('REST API') },
];
/** What an order is to WooCommerce Subscriptions, when it is active. */
const subscriptionOptions = woo.data.subscriptions
	? [
			{ value: 'parent', label: __('Subscription start') },
			{ value: 'renewal', label: __('Renewal') },
			{ value: 'switch', label: __('Subscription switch') },
			{ value: 'resubscribe', label: __('Resubscription') },
		]
	: [];

const originOptions = [
	{ value: 'organic', label: __('Organic') },
	{ value: 'referral', label: __('Referral') },
	{ value: 'utm', label: __('Campaign') },
	{ value: 'typein', label: __('Direct') },
	{ value: 'admin', label: __('Web admin') },
	{ value: 'mobile_app', label: __('Mobile app') },
	{ value: 'pos', label: __('Point of sale') },
];

const labelOf = (options: { value: string; label: string }[], value: string) => options.find((option) => option.value === value)?.label ?? value;

const activeFilters = computed<ActiveFilter[]>(() => {
	const value = filters.value;
	const list: ActiveFilter[] = [];

	if (value.search) list.push({ key: 'search', label: sprintf(__('Search: %s'), value.search) });
	if (value.date) list.push({ key: 'date', label: labelOf(dateOptions, value.date) });
	if (value.payment_method) list.push({ key: 'payment_method', label: sprintf(__('Payment: %s'), labelOf(paymentOptions.value, value.payment_method)) });
	if (value.created_via) list.push({ key: 'created_via', label: sprintf(__('Channel: %s'), labelOf(createdViaOptions, value.created_via)) });
	if (value.origin) list.push({ key: 'origin', label: sprintf(__('Origin: %s'), labelOf(originOptions, value.origin)) });
	if (value.subscription) list.push({ key: 'subscription', label: sprintf(__('Subscription: %s'), labelOf(subscriptionOptions, value.subscription)) });
	if (value.customer) list.push({ key: 'customer', label: sprintf(__('Customer: %s'), value.customer_name || `#${value.customer}`) });

	list.push(...activeOrderFilters(extensionFilters, value));

	return list;
});

function removeFilter(key: string): void {
	applyFilters(key === 'customer' ? { customer: '', customer_name: '' } : { [key]: '' });
}

function clearFilters(): void {
	const value = filters.value;

	applyFilters({ ...DEFAULT_FILTERS, ...orderFilterDefaults(extensionFilters), status: value.status, period: value.period, per_page: value.per_page, view: value.view, orderby: value.orderby, order: value.order });
}

const allSelected = computed({
	get: () => rows.value.length > 0 && rows.value.every((row) => selected.value.includes(row.id)),
	set: (on: boolean) => (selected.value = on ? rows.value.map((row) => row.id) : []),
});

function toggleRow(id: number, on: boolean): void {
	selected.value = on ? [...new Set([...selected.value, id])] : selected.value.filter((item) => item !== id);
}

const page = computed({ get: () => filters.value.page, set: (value: number) => setFilters({ page: value }) });
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
		<PageHeader :title="__('Orders')" :description="__('Track, fulfil and manage your store orders.')">
			<template #actions>
				<Segmented
					v-model="period"
					:label="__('Revenue period')"
					:options="[
						{ value: '7', label: __('7 days') },
						{ value: '30', label: __('30 days') },
						{ value: '90', label: __('90 days') },
					]"
				/>
				<Dropdown :items="pageLinks" :label="__('More')" sheet @select="$event === 'export' && exportCsv()">
					<template #trigger="{ toggle, attrs }">
						<Button variant="outline" icon-end="chevron-down" v-bind="attrs" @click="toggle">{{ __('More') }}</Button>
					</template>
				</Dropdown>
				<Button v-if="woo.can('edit_shop_orders')" icon="plus" to="/new">{{ __('Add order') }}</Button>
			</template>
		</PageHeader>

		<StatStrip :items="statItems" :loading="summaryQuery.isPending.value" :label="__('Order counters')" @select="selectStat" />

		<ListPanel
			:active-filters="activeFilters"
			:selected="board ? 0 : selected.length"
			:busy="orders.isLoading.value && !firstLoad"
			:total="orders.data.value?.total ?? 0"
			:total-pages="board ? 0 : (orders.data.value?.totalPages ?? 0)"
			:page="page"
			:per-page="filters.per_page"
			@update:page="page = $event"
			@update:per-page="applyFilters({ per_page: $event })"
			@remove-filter="removeFilter"
			@clear-filters="clearFilters"
			@clear-selection="selected = []"
		>
			<template v-if="!board" #tabs>
				<Tabs v-model="statusTab" :tabs="statusTabs" :label="__('Order status')" />
			</template>
			<template #search>
				<SearchField :model-value="filters.search" :label="__('Search orders')" :placeholder="__('Search order, customer or email')" @update:model-value="applyFilters({ search: $event })" />
			</template>
			<template #tools>
				<div v-if="!board" class="fd:w-full fd:@xl:w-56"><Select v-model="sort" :options="sortOptions" :aria-label="__('Sort by')" /></div>
				<Dropdown v-if="!board" :items="columnItems" :label="__('Visible columns')" @select="toggleColumn">
					<template #trigger="{ toggle, attrs }">
						<IconButton icon="columns" :label="__('Visible columns')" variant="outline" v-bind="attrs" @click="toggle" />
					</template>
				</Dropdown>
				<IconButton
					:icon="board ? 'list' : 'layout'"
					:label="board ? __('List view') : __('Board view')"
					variant="outline"
					@click="setFilters({ view: board ? 'list' : 'board' })"
				/>
				<IconButton icon="refresh-cw" :label="__('Refresh')" variant="outline" @click="refresh" />
			</template>
			<template #filters>
				<FormField :label="__('Date')"><Select :model-value="filters.date" :options="dateOptions" :placeholder="__('Any date')" @update:model-value="applyFilters({ date: $event })" /></FormField>
				<FormField v-if="paymentOptions.length" :label="__('Payment method')">
					<Select :model-value="filters.payment_method" :options="paymentOptions" :placeholder="__('Any payment method')" @update:model-value="applyFilters({ payment_method: $event })" />
				</FormField>
				<FormField :label="__('Channel')">
					<Select :model-value="filters.created_via" :options="createdViaOptions" :placeholder="__('Any channel')" @update:model-value="applyFilters({ created_via: $event })" />
				</FormField>
				<FormField :label="__('Origin')">
					<Select :model-value="filters.origin" :options="originOptions" :placeholder="__('Any origin')" @update:model-value="applyFilters({ origin: $event })" />
				</FormField>
				<FormField v-if="subscriptionOptions.length" :label="__('Subscription')">
					<Select :model-value="filters.subscription" :options="subscriptionOptions" :placeholder="__('Any order')" @update:model-value="applyFilters({ subscription: $event })" />
				</FormField>
				<FormField v-for="filter in extensionFilters" :key="filter.id" :label="filter.label">
					<Select :model-value="String(filters[orderFilterKey(filter.id)] ?? '')" :options="filter.options" :placeholder="filter.placeholder" @update:model-value="applyFilters({ [orderFilterKey(filter.id)]: $event })" />
				</FormField>
			</template>
			<template #notice>
				<div v-if="newOrders" class="fd:flex fd:flex-wrap fd:items-center fd:justify-between fd:gap-3 fd:border-t fd:border-ui-border fd:bg-ui-primary/10 fd:px-4 fd:py-3 fd:text-theme-sm fd:text-ui-text" role="status">
					<span class="fd:flex fd:items-center fd:gap-2">
						<Icon icon="bell-ring" :size="18" />
						{{ sprintf(_n('%d new order received', '%d new orders received', newOrders), newOrders) }}
					</span>
					<Button size="sm" @click="showNewOrders">{{ __('Show new orders') }}</Button>
				</div>
			</template>

			<template #bulk>
				<template v-if="isTrash">
					<Button size="sm" variant="outline" icon="undo" :loading="bulk.isLoading.value" @click="runBulk('restore')">{{ __('Restore') }}</Button>
					<Button size="sm" variant="danger" icon="trash" @click="confirmDelete('delete')">{{ __('Delete permanently') }}</Button>
				</template>
				<template v-else>
					<Dropdown :items="statusItems()" :label="__('Change status')" align="left" sheet @select="runBulk('status', $event)">
						<template #trigger="{ toggle, attrs }">
							<Button size="sm" variant="outline" icon-end="chevron-down" :loading="bulk.isLoading.value" v-bind="attrs" @click="toggle">{{ __('Change status') }}</Button>
						</template>
					</Dropdown>
					<Button size="sm" variant="outline" icon="arrow-in-down-square-half" @click="exportCsv">{{ __('Export CSV') }}</Button>
					<Button v-if="woo.can('delete_shop_orders')" size="sm" variant="danger" icon="trash" @click="confirmDelete('trash')">{{ __('Trash') }}</Button>
				</template>
			</template>

			<OrdersBoard v-if="board" :params="searchParams" :counts="summary?.counts ?? {}" @open="openDetails" />

			<template v-else>
				<!-- Also there during the first load, so the table does not move down when the rows arrive. -->
				<div v-if="rows.length || firstLoad" class="fd:flex fd:items-center fd:gap-3 fd:px-4 fd:pt-3 fd:@3xl:px-5">
					<Checkbox v-model="allSelected" :label="__('Select all on this page')" :disabled="!rows.length" />
				</div>

				<Table :columns="columns" :rows="rows" row-key="id" :loading="firstLoad" :error="orders.error.value" :caption="__('Orders')">
					<template #cell-select="{ row }">
						<Checkbox :model-value="selected.includes(row.id)" @update:model-value="toggleRow(row.id, $event)">
							<span class="fd:sr-only">{{ sprintf(__('Select order #%s'), row.number) }}</span>
						</Checkbox>
					</template>
					<template #cell-order="{ row }">
						<span class="fd:inline-flex fd:flex-col fd:whitespace-nowrap">
							<RouterLink :to="`/order/${row.id}`" class="fd:inline-flex fd:min-h-8 fd:items-center fd:font-medium fd:text-ui-text fd:hover:text-ui-primary">#{{ row.number }}</RouterLink>
							<span class="fd:text-theme-xs fd:text-ui-muted">{{ row.created_via === 'admin' ? __('Created in admin') : __('Online store') }}</span>
							<Badge v-if="row.flexify_subscription_relation" tone="info" class="fd:mt-1 fd:self-start">{{ labelOf(subscriptionOptions, row.flexify_subscription_relation) }}</Badge>
						</span>
					</template>
					<template #cell-customer="{ row }">
						<span class="fd:flex fd:min-w-0 fd:items-center fd:gap-3 fd:text-left fd:@3xl:min-w-48">
							<Avatar :name="customerName(row)" :size="32" class="fd:hidden fd:@3xl:inline-flex" />
							<span class="fd:min-w-0">
								<span class="fd:block fd:truncate fd:font-medium fd:text-ui-text">{{ customerName(row) }}</span>
								<span class="fd:block fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ row.billing?.email || '—' }}</span>
								<span v-if="row.billing?.phone" class="fd:block fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ row.billing.phone }}</span>
							</span>
						</span>
					</template>
					<template #cell-status="{ row }">
						<Badge :tone="statusTone(row.status)">{{ statusLabel(row.status) }}</Badge>
					</template>
					<template #cell-items="{ row }">
						<span class="fd:font-medium fd:tabular-nums">{{ itemsCount(row) }}</span>
					</template>
					<template #cell-total="{ row }">
						<span class="fd:inline-flex fd:flex-col fd:items-end fd:whitespace-nowrap">
							<span class="fd:font-medium fd:text-ui-text">{{ price(row.total, row) }}</span>
							<span v-if="totalRefunded(row)" class="fd:text-theme-xs fd:text-ui-danger">{{ sprintf(__('%s refunded'), price(totalRefunded(row), row)) }}</span>
						</span>
					</template>
					<template #cell-payment="{ row }">
						<span class="fd:whitespace-nowrap">{{ row.payment_method_title || '—' }}</span>
					</template>
					<template #cell-shipping="{ row }">
						<span class="fd:block fd:min-w-32">
							<span class="fd:block fd:truncate">{{ shippingSummary(row).location || '—' }}</span>
							<span v-if="shippingSummary(row).method" class="fd:block fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ shippingSummary(row).method }}</span>
						</span>
					</template>
					<template v-for="column in extraColumns" #[`cell-${column.slot}`]="{ row }">
						<!-- eslint-disable-next-line vue/no-v-html -- cut down by wp_kses on the server (WooCommerceOrderColumns) -->
						<span v-if="extraCell(row, column.key)" class="fd:block fd:text-theme-sm fd:[&_a]:text-ui-primary fd:[&_a]:underline" :data-order-column="column.key" v-html="extraCell(row, column.key)" />
						<!-- A page that just arrived still waits for its cells. -->
						<Skeleton v-else-if="extraCell(row, column.key) === undefined && pluginColumns.isLoading.value" />
						<span v-else aria-hidden="true">—</span>
					</template>
					<template #cell-date="{ row }">
						<time :datetime="row.date_created" :title="formatDate(row.date_created, true)" class="fd:whitespace-nowrap">{{ relativeDate(row.date_created) }}</time>
					</template>
					<template #cell-actions="{ row }">
						<div class="fd:flex fd:justify-end fd:gap-1">
							<IconButton v-if="row.status !== 'trash'" icon="eye" :label="sprintf(__('Quick preview of order #%s'), row.number)" @click="openPreview(row)" />
							<Dropdown :items="rowActions(row)" :label="sprintf(__('Actions for order #%s'), row.number)" sheet @select="onRowAction(row, $event)">
								<template #trigger="{ toggle, attrs }">
									<IconButton icon="dots-vertical" :label="sprintf(__('Actions for order #%s'), row.number)" v-bind="attrs" @click="toggle" />
								</template>
							</Dropdown>
						</div>
					</template>
					<template #empty>
						<EmptyState
							icon="shopping-bag"
							:title="hasActiveFilters ? __('No orders match your filters') : __('No orders yet')"
							:description="hasActiveFilters ? __('Try adjusting the search or date range.') : __('New orders will appear here as soon as customers check out.')"
						>
							<Button v-if="hasActiveFilters" variant="outline" icon="x" @click="clearFilters">{{ __('Clear filters') }}</Button>
							<Button v-else-if="woo.can('edit_shop_orders')" icon="plus" to="/new">{{ __('Add order') }}</Button>
						</EmptyState>
					</template>
				</Table>
			</template>
		</ListPanel>

		<OrderPreview v-model:open="previewOpen" :order="preview" @status-changed="refresh" @open-details="openDetails" />
	</div>
</template>
