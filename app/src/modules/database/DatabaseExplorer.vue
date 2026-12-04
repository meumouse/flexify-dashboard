<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { __, sprintf } from '@/core/i18n';
import SearchBox from '@/ui/SearchBox.vue';
import { useRouteFilters } from '@/composables/useRouteFilters';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Pagination from '@/ui/Pagination.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Table, { type TableColumn as KitColumn } from '@/ui/Table.vue';
import Tabs from '@/ui/Tabs.vue';
import DropTableModal from './DropTableModal.vue';
import QueryBox from './QueryBox.vue';
import ResultTable from './ResultTable.vue';
import { useTableData, useTableStructure, useTables } from './api';
import { formatSize } from './database';

/**
 * The database explorer: the tables of the site, what is in them, and a box for running a read-only
 * query. Wide screens show the tables beside the chosen one; on a phone and a tablet the list and the
 * table are a stack — picking a table adds a history entry, so the back gesture returns to the list.
 */

const DEFAULTS = { table: '', tab: 'data', page: 1, per_page: 25 };

const route = useRoute();
const router = useRouter();
const { filters, setFilters } = useRouteFilters(DEFAULTS);
const tables = useTables();
const tableSearch = ref('');
const dropOpen = ref(false);

const table = computed(() => filters.value.table);
const structure = useTableStructure(() => (filters.value.tab === 'structure' && table.value ? table.value : null));
const data = useTableData(
	() => (filters.value.tab === 'data' && table.value ? table.value : null),
	() => filters.value.page,
	() => filters.value.per_page,
);

const shown = computed(() => (tables.data.value ?? []).filter((item) => item.name.toLowerCase().includes(tableSearch.value.trim().toLowerCase())));
const current = computed(() => tables.data.value?.find((item) => item.name === table.value));

const tabs = [
	{ value: 'data', label: __('Rows') },
	{ value: 'structure', label: __('Columns') },
	{ value: 'query', label: __('Query') },
];

const tab = computed({ get: () => filters.value.tab, set: (value: string) => setFilters({ tab: value, page: 1 }) });

const perPageOptions = ['25', '50', '100'].map((value) => ({ value, label: value }));

const structureColumns = computed<KitColumn[]>(() => [
	{ key: 'Field', label: __('Column') },
	{ key: 'Type', label: __('Type') },
	{ key: 'Null', label: __('Empty allowed') },
	{ key: 'Key', label: __('Key') },
	{ key: 'Default', label: __('Default') },
]);

/** Back from a table to the list: through history when the list is what came before. */
function back(): void {
	if (window.history.state?.back) {
		router.back();
	} else {
		setFilters({ table: '', page: 1, tab: 'data' });
	}
}

const tableLink = (name: string) => ({ path: route.path, query: { table: name } });
</script>

<template>
	<PageHeader :title="table || __('Database')" :description="table ? '' : sprintf(__('%s table(s)'), String(tables.data.value?.length ?? 0))" :back="Boolean(table)" @back="back">
		<template v-if="table" #actions>
			<Button variant="outline" size="sm" icon="trash" class="text-ui-danger max-sm:h-11" @click="dropOpen = true">{{ __('Delete table') }}</Button>
		</template>
	</PageHeader>

	<div class="mt-6 grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
		<Card flush :class="['flex flex-col lg:max-h-[40rem]', table ? 'max-lg:hidden' : '']" body-class="flex min-h-0 flex-1 flex-col">
			<div class="border-b border-ui-border p-3">
				<SearchBox v-model="tableSearch" :label="__('Search tables')" :delay="0" />
			</div>
			<div class="min-h-0 flex-1 overflow-y-auto p-2">
				<div v-if="tables.isPending.value" class="flex flex-col gap-2 p-1" role="status">
					<span class="sr-only">{{ __('Loading') }}</span>
					<Skeleton v-for="index in 10" :key="index" height="2rem" />
				</div>
				<nav v-else :aria-label="__('Tables')">
					<ul class="flex flex-col gap-0.5">
						<li v-for="item in shown" :key="item.name">
							<!-- Selected: on the tint, plain primary and muted grey miss 4.5:1; the hover shade is the stronger one in both schemes. -->
							<RouterLink
								:to="tableLink(item.name)"
								:aria-current="table === item.name ? 'page' : undefined"
								:class="[
									'flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-theme-xs transition-colors lg:min-h-8 focus-visible:outline-2 focus-visible:outline-ui-primary',
									table === item.name ? 'bg-ui-primary/10 font-medium text-ui-primary-hover' : 'text-ui-text hover:bg-ui-surface-muted',
								]"
							>
								<span class="truncate font-mono">{{ item.name }}</span>
								<span :class="['shrink-0', table === item.name ? '' : 'text-ui-muted']">{{ item.row_count }}</span>
							</RouterLink>
						</li>
					</ul>
				</nav>
			</div>
		</Card>

		<div :class="['min-w-0', table ? '' : 'max-lg:hidden']">
			<Card v-if="!table">
				<EmptyState icon="database" :title="__('Choose a table to look inside it.')" />
			</Card>

			<template v-else>
				<p v-if="current" class="mb-4 flex flex-wrap items-center gap-2 text-theme-xs text-ui-muted">
					{{ sprintf(__('%1$s rows · %2$s'), String(current.row_count), formatSize(current.size_mb)) }}
					<Badge v-if="current.is_wp_table" tone="info">{{ __('WordPress table') }}</Badge>
				</p>

				<Tabs v-model="tab" :tabs="tabs" :label="__('Table views')">
					<QueryBox v-if="tab === 'query'" :key="table" :table="table" />

					<Card v-else-if="tab === 'structure'" flush>
						<div class="@container">
							<Table :columns="structureColumns" :rows="structure.data.value ?? []" row-key="Field" :loading="structure.isPending.value" :error="structure.error.value" :caption="__('Columns')">
								<template #cell-Field="{ row }"><span class="font-mono text-theme-xs font-medium">{{ row.Field }}</span></template>
								<template #cell-Type="{ row }"><span class="break-all font-mono text-theme-xs">{{ row.Type }}</span></template>
								<template #cell-Null="{ row }">{{ row.Null === 'YES' ? __('Yes') : __('No') }}</template>
								<template #cell-Key="{ row }">
									<Badge v-if="row.Key" :tone="row.Key === 'PRI' ? 'info' : 'neutral'">{{ row.Key }}</Badge>
									<span v-else class="text-ui-muted">—</span>
								</template>
								<template #cell-Default="{ row }">
									<span v-if="row.Default !== null" class="font-mono text-theme-xs">{{ row.Default }}</span>
									<span v-else class="font-mono text-theme-xs text-ui-muted">NULL</span>
								</template>
								<template #empty><EmptyState icon="table" :title="__('No columns')" /></template>
							</Table>
						</div>
					</Card>

					<Card v-else flush>
						<ResultTable :rows="Array.isArray(data.data.value?.data) ? data.data.value.data : []" :loading="data.isPending.value" :caption="sprintf(__('Rows of %s'), table)" />
						<template #footer>
							<div class="flex w-full flex-wrap items-center justify-between gap-3">
								<Select
									:model-value="String(filters.per_page)"
									:options="perPageOptions"
									:aria-label="__('Rows per page')"
									class="w-24"
									@update:model-value="(value: string) => setFilters({ per_page: Number(value), page: 1 })"
								/>
								<Pagination :model-value="filters.page" :total-pages="data.data.value?.pagination?.total_pages ?? 1" @update:model-value="(page: number) => setFilters({ page })" />
							</div>
						</template>
					</Card>
				</Tabs>
			</template>
		</div>
	</div>

	<DropTableModal v-model:open="dropOpen" :table="table" @dropped="setFilters({ table: '', tab: 'data', page: 1 })" />
</template>
