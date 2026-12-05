<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { computed } from 'vue';
import { __, sprintf } from '@/core/i18n';
import Avatar from '@/ui/Avatar.vue';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Link from '@/ui/Link.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Select from '@/ui/Select.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import Tabs from '@/ui/Tabs.vue';
import { customerFromAccount, customerLabel, customerLocation, customerReportParams, type CustomerAccount, type CustomerFilters, type CustomerReportRow } from '@/shared/woo/customers';
import ListPanel from '../components/ListPanel.vue';
import SearchField from '../components/SearchField.vue';
import { useWooApi, withQuery } from '../api';
import { formatDate } from '../orders/orderFormat';
import type { ListPage } from '../queries';
import { useRouteFilters } from '../shared/routeFilters';
import { useWooStore } from '../store';
import { customerKeys } from './queries';

/**
 * The store's customers, registered and guests, from WooCommerce's customers report: what each one
 * bought, spent and when they were last seen. Filters live in the address.
 */

const woo = useWooStore();
const { analytics, wc } = useWooApi();

// Without Analytics there is no customers report: the list falls back to the accounts.
const hasReport = woo.has('analytics');

const DEFAULTS = { search: '', type: 'all', orderby: 'date_last_active', order: 'desc', page: 1, per_page: 20 };
const { filters, setFilters } = useRouteFilters(DEFAULTS);

const params = computed(() => customerReportParams(filters.value as CustomerFilters));

const list = useQuery<ListPage<CustomerReportRow>>({
	key: () => customerKeys.list({ ...params.value, report: hasReport ? 1 : 0 }),
	query: async () => {
		if (hasReport) {
			return analytics.requestPage<CustomerReportRow>(withQuery('reports/customers', params.value));
		}

		const page = await wc.requestPage<CustomerAccount>(withQuery('customers', { page: filters.value.page, per_page: filters.value.per_page, search: filters.value.search || undefined, role: 'all' }));

		return { ...page, items: page.items.map(customerFromAccount) };
	},
	placeholderData: (previous) => previous,
});

const rows = computed(() => list.data.value?.items ?? []);

const typeTabs = [
	{ value: 'all', label: __('All') },
	{ value: 'registered', label: __('Registered') },
	{ value: 'guest', label: __('Guests') },
];

const sortOptions = [
	{ value: 'date_last_active:desc', label: __('Last active') },
	{ value: 'date_registered:desc', label: __('Newest') },
	{ value: 'total_spend:desc', label: __('Highest spend') },
	{ value: 'orders_count:desc', label: __('Most orders') },
	{ value: 'avg_order_value:desc', label: __('Highest average order') },
	{ value: 'name:asc', label: __('Name (A–Z)') },
];

const type = computed({ get: () => String(filters.value.type), set: (value: string) => setFilters({ type: value, page: 1 }) });
const sort = computed({
	get: () => `${filters.value.orderby}:${filters.value.order}`,
	set: (value: string) => {
		const [orderby, order] = value.split(':');
		setFilters({ orderby, order, page: 1 });
	},
});

const columns = computed<TableColumn[]>(() => [
	{ key: 'name', label: __('Customer') },
	{ key: 'location', label: __('Location'), hideOnMobile: true },
	{ key: 'orders_count', label: __('Orders'), align: 'right' },
	{ key: 'total_spend', label: __('Total spend'), align: 'right' },
	{ key: 'avg_order_value', label: __('Average order'), align: 'right', hideOnMobile: true },
	{ key: 'date_last_active', label: __('Last active'), hideOnMobile: true },
]);
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
		<PageHeader :title="__('Customers')" :description="__('Everyone who bought from the store, with what they spent.')">
			<template #actions>
				<Button variant="outline" icon="arrow-up-right" :href="woo.data.urls.classic_customers">{{ __('Classic screen') }}</Button>
				<Button v-if="woo.can('create_users')" icon="plus" to="/new">{{ __('Add customer') }}</Button>
			</template>
		</PageHeader>

		<ListPanel
			:busy="list.isLoading.value && !list.isPending.value"
			:total="list.data.value?.total ?? 0"
			:total-pages="list.data.value?.totalPages ?? 0"
			:page="Number(filters.page)"
			:per-page="Number(filters.per_page)"
			@update:page="setFilters({ page: $event })"
			@update:per-page="setFilters({ per_page: $event, page: 1 })"
		>
			<template v-if="hasReport" #tabs>
				<Tabs v-model="type" :tabs="typeTabs" :label="__('Customer type')" />
			</template>
			<template #search>
				<SearchField
					:model-value="String(filters.search)"
					:label="__('Search customers')"
					:placeholder="__('Search by name, username or e-mail')"
					@update:model-value="setFilters({ search: $event, page: 1 })"
				/>
			</template>
			<template v-if="hasReport" #tools>
				<Select v-model="sort" :options="sortOptions" :aria-label="__('Sort customers')" class="fd:w-full fd:sm:w-56" />
			</template>

			<Table :columns="columns" :rows="rows" row-key="id" :loading="list.isPending.value" :error="list.error.value" :caption="__('Customers')">
				<template #cell-name="{ row }">
					<div class="fd:flex fd:min-w-0 fd:items-center fd:gap-3">
						<Avatar :name="customerLabel(row)" :size="36" />
						<div class="fd:min-w-0">
							<Link :to="row.user_id ? `/user/${row.user_id}` : `/guest/${row.id}`" class="fd:block fd:truncate fd:font-medium">{{ customerLabel(row) }}</Link>
							<p class="fd:truncate fd:text-theme-xs fd:text-ui-muted">
								{{ row.email }}
								<Badge v-if="!row.user_id" tone="neutral" class="fd:ms-1">{{ __('Guest') }}</Badge>
							</p>
						</div>
					</div>
				</template>
				<template #cell-location="{ row }">{{ customerLocation(row) || '—' }}</template>
				<template #cell-orders_count="{ row }">
					<span class="fd:tabular-nums">{{ Number.isNaN(row.orders_count) ? '—' : Number(row.orders_count).toLocaleString() }}</span>
				</template>
				<template #cell-total_spend="{ row }">
					<span class="fd:font-medium fd:tabular-nums">{{ Number.isNaN(row.total_spend) ? '—' : woo.price(row.total_spend) }}</span>
				</template>
				<template #cell-avg_order_value="{ row }">
					<span class="fd:tabular-nums">{{ Number.isNaN(row.avg_order_value) ? '—' : woo.price(row.avg_order_value) }}</span>
				</template>
				<template #cell-date_last_active="{ row }">{{ row.date_last_active ? formatDate(row.date_last_active) : '—' }}</template>
				<template #empty>
					<EmptyState
						icon="group"
						:title="filters.search ? __('No customers match your search') : __('No customers yet')"
						:description="filters.search ? sprintf(__('Nothing found for “%s”.'), String(filters.search)) : __('Customers show up here after their first order.')"
					/>
				</template>
			</Table>
		</ListPanel>
	</div>
</template>
