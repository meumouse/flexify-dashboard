<script setup lang="ts">
import { computed } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useSelection } from '@/composables/useSelection';
import { useToasts } from '@/composables/useToasts';
import { __, _n, sprintf } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Checkbox from '@/ui/Checkbox.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Select from '@/ui/Select.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import Tabs from '@/ui/Tabs.vue';
import { isDestructiveAction, itemsSummary, subscriptionStatusTone, type SubscriptionAction, type SubscriptionRow } from '@/shared/woo/subscriptions';
import ListPanel, { type ActiveFilter } from '../components/ListPanel.vue';
import SearchField from '../components/SearchField.vue';
import { formatDate } from '../orders/orderFormat';
import { useRouteFilters } from '../shared/routeFilters';
import { useWooStore } from '../store';
import { useSubscriptions, useSubscriptionsBulk, useSubscriptionsSummary } from './queries';

/**
 * The store's subscriptions: status tabs with their counts, search, filters kept in the address,
 * sorting by the next payment, and the status changes the plugin allows for each one.
 */

const DEFAULT_FILTERS = {
	status: 'any',
	search: '',
	payment_method: '',
	next_payment: '',
	gifted: '',
	customer: '',
	customer_name: '',
	product: '',
	product_name: '',
	orderby: 'date',
	order: 'desc',
	page: 1,
	per_page: 20,
};

const woo = useWooStore();
const confirm = useConfirm();
const toasts = useToasts();
const { filters, setFilters } = useRouteFilters(DEFAULT_FILTERS);
const subscriptions = woo.data.subscriptions;

/** A filter change starts over on the first page. */
const applyFilters = (patch: Partial<typeof DEFAULT_FILTERS>) => setFilters({ ...patch, page: 1 });

/** Days ahead of today, as the `Y-m-d` the route takes. */
function dayFromToday(days: number): string {
	const date = new Date();

	date.setDate(date.getDate() + days);

	return date.toISOString().slice(0, 10);
}

const nextPaymentRange = computed(() => {
	switch (filters.value.next_payment) {
		case 'overdue':
			return { next_payment_before: dayFromToday(-1) };
		case '7':
			return { next_payment_after: dayFromToday(0), next_payment_before: dayFromToday(7) };
		case '30':
			return { next_payment_after: dayFromToday(0), next_payment_before: dayFromToday(30) };
		default:
			return {};
	}
});

const listParams = computed(() => ({
	status: filters.value.status,
	search: filters.value.search,
	payment_method: filters.value.payment_method,
	gifted: filters.value.gifted,
	customer: filters.value.customer,
	product: filters.value.product,
	orderby: filters.value.orderby,
	order: filters.value.order,
	page: filters.value.page,
	per_page: filters.value.per_page,
	...nextPaymentRange.value,
}));

const list = useSubscriptions(() => listParams.value);
const summary = useSubscriptionsSummary();
const bulk = useSubscriptionsBulk();

const rows = computed(() => list.data.value?.items ?? []);
const firstLoad = computed(() => list.isPending.value);
const isTrash = computed(() => filters.value.status === 'trash');
const { selected, all: allSelected, toggle: toggleRow, clear: clearSelection } = useSelection(() => rows.value.map((row) => row.id));

const statusLabels = new Map((subscriptions?.statuses ?? []).map((status) => [status.value, status.label]));
const statusLabel = (status: string) => statusLabels.get(status) ?? status;

const statusTabs = computed(() => {
	const counts = summary.data.value ?? {};
	const count = (key: string) => counts[key as keyof typeof counts];
	const label = (text: string, key: string) => (count(key) === undefined ? text : `${text} (${Number(count(key)).toLocaleString()})`);

	return [
		{ value: 'any', label: label(__('All'), 'any') },
		...(subscriptions?.statuses ?? []).filter((status) => (count(status.value) ?? 0) > 0 || status.value === filters.value.status).map((status) => ({ value: status.value, label: label(status.label, status.value) })),
		...((count('trash') ?? 0) > 0 || isTrash.value ? [{ value: 'trash', label: label(__('Trash'), 'trash') }] : []),
	];
});

const statusTab = computed({ get: () => String(filters.value.status), set: (value: string) => applyFilters({ status: value }) });

const sortOptions = [
	{ value: 'date:desc', label: __('Newest') },
	{ value: 'date:asc', label: __('Oldest') },
	{ value: 'next_payment:asc', label: __('Next payment (soonest)') },
	{ value: 'next_payment:desc', label: __('Next payment (latest)') },
	{ value: 'start:desc', label: __('Start date') },
	{ value: 'end:asc', label: __('End date') },
];

const sort = computed({
	get: () => `${filters.value.orderby}:${filters.value.order}`,
	set: (value: string) => {
		const [orderby, order] = value.split(':');
		applyFilters({ orderby, order });
	},
});

const paymentOptions = computed(() => [{ value: 'manual', label: __('Manual renewal') }, ...woo.data.payment_gateways.map((gateway) => ({ value: gateway.value, label: gateway.label }))]);

const nextPaymentOptions = [
	{ value: 'overdue', label: __('Overdue') },
	{ value: '7', label: __('In the next 7 days') },
	{ value: '30', label: __('In the next 30 days') },
];

const giftedOptions = [
	{ value: 'yes', label: __('Gifts') },
	{ value: 'no', label: __('Not gifts') },
];

const labelOf = (options: { value: string; label: string }[], value: string) => options.find((option) => option.value === value)?.label ?? value;

const activeFilters = computed<ActiveFilter[]>(() => {
	const value = filters.value;
	const chips: ActiveFilter[] = [];

	if (value.search) chips.push({ key: 'search', label: sprintf(__('Search: %s'), value.search) });
	if (value.payment_method) chips.push({ key: 'payment_method', label: sprintf(__('Payment: %s'), labelOf(paymentOptions.value, value.payment_method)) });
	if (value.next_payment) chips.push({ key: 'next_payment', label: sprintf(__('Next payment: %s'), labelOf(nextPaymentOptions, value.next_payment)) });
	if (value.gifted) chips.push({ key: 'gifted', label: labelOf(giftedOptions, value.gifted) });
	if (value.customer) chips.push({ key: 'customer', label: sprintf(__('Customer: %s'), value.customer_name || `#${value.customer}`) });
	if (value.product) chips.push({ key: 'product', label: sprintf(__('Product: %s'), value.product_name || `#${value.product}`) });

	return chips;
});

function removeFilter(key: string): void {
	if (key === 'customer' || key === 'product') {
		applyFilters({ [key]: '', [`${key}_name`]: '' });
		return;
	}

	applyFilters({ [key]: '' });
}

function clearFilters(): void {
	applyFilters({ search: '', payment_method: '', next_payment: '', gifted: '', customer: '', customer_name: '', product: '', product_name: '' });
}

const hasActiveFilters = computed(() => activeFilters.value.length > 0);

/** What each action is called, on a row and in the selection bar. */
function actionLabel(action: SubscriptionAction, row?: SubscriptionRow): string {
	switch (action) {
		case 'active':
			return __('Reactivate');
		case 'on-hold':
			return __('Suspend');
		case 'cancel':
			return __('Cancel at the end of the paid period');
		case 'cancel-now':
			return row?.status === 'pending-cancel' ? __('Cancel now') : __('Cancel immediately');
		case 'trash':
			return __('Move to trash');
		case 'untrash':
			return __('Restore');
		case 'delete':
			return __('Delete permanently');
	}
}

const ACTION_ICONS: Record<SubscriptionAction, string> = {
	active: 'check-circle',
	'on-hold': 'clock',
	cancel: 'calendar',
	'cancel-now': 'x-circle',
	trash: 'trash',
	untrash: 'undo',
	delete: 'trash',
};

function rowActions(row: SubscriptionRow): DropdownItem[] {
	const filtersOf: DropdownItem[] = [
		...(row.customer.id ? [{ id: 'customer', label: __('Subscriptions of this customer'), icon: 'user' }] : []),
		...(row.items[0] ? [{ id: 'product', label: sprintf(__('Subscriptions to %s'), row.items[0].name), icon: 'package' }] : []),
	];

	return [
		{ id: 'classic', label: __('Open in classic screen'), icon: 'arrow-up-right', href: classicEditUrl(row.id) },
		...filtersOf,
		...(row.actions.length ? [{ id: 'sep', label: '', separator: true }] : []),
		...row.actions.map((action) => ({ id: `action:${action}`, label: actionLabel(action, row), icon: ACTION_ICONS[action], danger: isDestructiveAction(action) || action === 'trash' })),
	];
}

/** The plugin's edit screen for a subscription, for the current order storage. */
function classicEditUrl(id: number): string {
	const base = woo.data.urls.classic_subscriptions ?? '';

	return woo.data.hpos ? `${base}&action=edit&id=${id}` : base.replace(/edit\.php\?post_type=shop_subscription/, `post.php?post=${id}&action=edit`);
}

function onRowAction(row: SubscriptionRow, id: string): void {
	if (id.startsWith('action:')) {
		void runAction(id.slice(7) as SubscriptionAction, [row.id], row);
		return;
	}

	if (id === 'customer') {
		applyFilters({ customer: String(row.customer.id), customer_name: row.customer.name });
	}

	if (id === 'product' && row.items[0]) {
		applyFilters({ product: String(row.items[0].product_id), product_name: row.items[0].name });
	}
}

/** Ask before what cannot be undone with one click: cancelling and deleting. */
async function confirmAction(action: SubscriptionAction, count: number, row?: SubscriptionRow): Promise<boolean> {
	if (!isDestructiveAction(action)) {
		return true;
	}

	const messages: Partial<Record<SubscriptionAction, string>> = {
		cancel: _n(
			'The subscription stops renewing and ends when the period already paid for is over.',
			'%d subscriptions stop renewing and end when the period already paid for is over.',
			count,
		),
		'cancel-now': _n('The subscription ends now and will not renew.', '%d subscriptions end now and will not renew.', count),
		delete: _n('The subscription will be permanently deleted. This cannot be undone.', '%d subscriptions will be permanently deleted. This cannot be undone.', count),
	};

	return confirm({
		title: row ? sprintf(__('%1$s subscription #%2$s?'), actionLabel(action, row), row.number) : `${actionLabel(action)}?`,
		message: sprintf(messages[action] ?? '', count),
		confirmLabel: actionLabel(action, row),
		danger: true,
	});
}

async function runAction(action: SubscriptionAction, ids: number[] = selected.value, row?: SubscriptionRow): Promise<void> {
	if (!ids.length || !(await confirmAction(action, ids.length, row))) {
		return;
	}

	const { updated = [], failed = [] } = (await bulk.mutateAsync({ ids, action })) ?? {};

	if (updated.length) {
		toasts.success(sprintf(_n('%d subscription updated', '%d subscriptions updated', updated.length), updated.length));
	}

	if (failed.length) {
		toasts.error(failed[0]?.message || '', { title: sprintf(_n('%d subscription could not be updated', '%d subscriptions could not be updated', failed.length), failed.length) });
	}

	clearSelection();
}

/** Actions for the selection: the ones at least one selected row allows (the server says which failed). */
const bulkActions = computed<SubscriptionAction[]>(() => {
	const chosen = rows.value.filter((row) => selected.value.includes(row.id));
	const order: SubscriptionAction[] = ['active', 'on-hold', 'cancel', 'cancel-now', 'trash', 'untrash', 'delete'];

	return order.filter((action) => chosen.some((row) => row.actions.includes(action)));
});

const columns = computed<TableColumn[]>(() => [
	{ key: 'select', label: __('Select'), srOnly: true },
	{ key: 'subscription', label: __('Subscription') },
	{ key: 'status', label: __('Status') },
	{ key: 'items', label: __('Items'), hideOnMobile: true },
	{ key: 'total', label: __('Recurring total'), align: 'right' },
	{ key: 'start', label: __('Start'), hideOnMobile: true },
	{ key: 'next_payment', label: __('Next payment') },
	{ key: 'end', label: __('End'), hideOnMobile: true },
	{ key: 'orders', label: __('Orders'), align: 'center', hideOnMobile: true },
	{ key: 'actions', label: __('Actions'), srOnly: true, align: 'right' },
]);
</script>

<template>
	<div class="flex flex-col gap-6 @container">
		<PageHeader :title="__('Subscriptions')" :description="__('Recurring purchases, their schedule and their renewals.')">
			<template #actions>
				<Button variant="outline" icon="arrow-up-right" :href="woo.data.urls.classic_subscriptions">{{ __('Classic screen') }}</Button>
				<Button v-if="woo.can('manage_woocommerce')" variant="outline" icon="cog" :href="subscriptions?.urls.settings">{{ __('Settings') }}</Button>
			</template>
		</PageHeader>

		<ListPanel
			:active-filters="activeFilters"
			:selected="selected.length"
			:busy="list.isLoading.value && !firstLoad"
			:total="list.data.value?.total ?? 0"
			:total-pages="list.data.value?.totalPages ?? 0"
			:page="Number(filters.page)"
			:per-page="Number(filters.per_page)"
			@update:page="setFilters({ page: $event })"
			@update:per-page="applyFilters({ per_page: $event })"
			@remove-filter="removeFilter"
			@clear-filters="clearFilters"
			@clear-selection="clearSelection"
		>
			<template #tabs>
				<Tabs v-model="statusTab" :tabs="statusTabs" :label="__('Subscription status')" />
			</template>
			<template #search>
				<SearchField
					:model-value="String(filters.search)"
					:label="__('Search subscriptions')"
					:placeholder="__('Search number, customer or e-mail')"
					@update:model-value="applyFilters({ search: $event })"
				/>
			</template>
			<template #tools>
				<div class="w-full @xl:w-60"><Select v-model="sort" :options="sortOptions" :aria-label="__('Sort by')" /></div>
			</template>
			<template #filters>
				<FormField :label="__('Next payment')">
					<Select :model-value="String(filters.next_payment)" :options="nextPaymentOptions" :placeholder="__('Any date')" @update:model-value="applyFilters({ next_payment: $event })" />
				</FormField>
				<FormField :label="__('Payment method')">
					<Select :model-value="String(filters.payment_method)" :options="paymentOptions" :placeholder="__('Any payment method')" @update:model-value="applyFilters({ payment_method: $event })" />
				</FormField>
				<FormField v-if="subscriptions?.modules.gifting" :label="__('Gifts')">
					<Select :model-value="String(filters.gifted)" :options="giftedOptions" :placeholder="__('Gifts or not')" @update:model-value="applyFilters({ gifted: $event })" />
				</FormField>
			</template>

			<template #bulk>
				<Button
					v-for="action in bulkActions"
					:key="action"
					size="sm"
					:variant="isDestructiveAction(action) || action === 'trash' ? 'danger' : 'outline'"
					:icon="ACTION_ICONS[action]"
					:loading="bulk.isLoading.value"
					@click="runAction(action)"
				>
					{{ actionLabel(action) }}
				</Button>
			</template>

			<div v-if="rows.length || firstLoad" class="flex items-center gap-3 px-4 pt-3 @3xl:px-5">
				<Checkbox v-model="allSelected" :label="__('Select all on this page')" :disabled="!rows.length" />
			</div>

			<Table :columns="columns" :rows="rows" row-key="id" :loading="firstLoad" :error="list.error.value" :caption="__('Subscriptions')">
				<template #cell-select="{ row }">
					<Checkbox :model-value="selected.includes(row.id)" @update:model-value="toggleRow(row.id, $event)">
						<span class="sr-only">{{ sprintf(__('Select subscription #%s'), row.number) }}</span>
					</Checkbox>
				</template>
				<template #cell-subscription="{ row }">
					<span class="flex min-w-0 flex-col">
						<a :href="classicEditUrl(row.id)" class="inline-flex min-h-8 items-center font-medium text-ui-text hover:text-ui-primary">#{{ row.number }}</a>
						<span class="truncate text-theme-xs text-ui-muted">{{ row.customer.name || row.customer.email || __('Guest') }}</span>
					</span>
				</template>
				<template #cell-status="{ row }">
					<Badge :tone="subscriptionStatusTone(row.status)">{{ statusLabel(row.status) }}</Badge>
				</template>
				<template #cell-items="{ row }">
					<span class="block max-w-64 truncate">{{ itemsSummary(row.items, __('+%d more')) || '—' }}</span>
				</template>
				<template #cell-total="{ row }">
					<span class="inline-flex flex-col items-end whitespace-nowrap">
						<span class="font-medium text-ui-text">{{ row.recurring || woo.price(row.total) }}</span>
						<span class="text-theme-xs text-ui-muted">{{ row.payment_method_title }}</span>
					</span>
				</template>
				<template #cell-start="{ row }">
					<span class="whitespace-nowrap">{{ formatDate(row.dates.start) || '—' }}</span>
				</template>
				<template #cell-next_payment="{ row }">
					<span class="inline-flex flex-col whitespace-nowrap">
						<span>{{ formatDate(row.dates.next_payment) || '—' }}</span>
						<Badge v-if="row.overdue" tone="danger">{{ __('Overdue') }}</Badge>
					</span>
				</template>
				<template #cell-end="{ row }">
					<span class="whitespace-nowrap">{{ formatDate(row.dates.end) || __('When cancelled') }}</span>
				</template>
				<template #cell-orders="{ row }">
					<span class="tabular-nums">{{ row.orders.toLocaleString() }}</span>
				</template>
				<template #cell-actions="{ row }">
					<Dropdown :items="rowActions(row)" :label="sprintf(__('Actions for subscription #%s'), row.number)" sheet @select="onRowAction(row, $event)">
						<template #trigger="{ toggle, attrs }">
							<IconButton icon="dots-vertical" :label="sprintf(__('Actions for subscription #%s'), row.number)" v-bind="attrs" @click="toggle" />
						</template>
					</Dropdown>
				</template>
				<template #empty>
					<EmptyState
						icon="refresh-cw"
						:title="hasActiveFilters ? __('No subscriptions match your filters') : __('No subscriptions yet')"
						:description="hasActiveFilters ? '' : __('Subscriptions show up here when a customer buys a subscription product.')"
					>
						<Button v-if="hasActiveFilters" variant="outline" icon="x" @click="clearFilters">{{ __('Clear filters') }}</Button>
					</EmptyState>
				</template>
			</Table>
		</ListPanel>
	</div>
</template>
