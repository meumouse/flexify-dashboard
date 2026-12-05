<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { htmlToText } from '@/core/html';
import { __, _n, sprintf } from '@/core/i18n';
import { useSessionStore } from '@/stores/session';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Checkbox from '@/ui/Checkbox.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Select from '@/ui/Select.vue';
import Switch from '@/ui/Switch.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import Tabs from '@/ui/Tabs.vue';
import type { BulkPriceValue, Product } from '@/shared/woo/types';
import ListPanel, { type ActiveFilter } from '../components/ListPanel.vue';
import SearchField from '../components/SearchField.vue';
import StatStrip, { type StatItem } from '../components/StatStrip.vue';
import Thumb from '../components/Thumb.vue';
import { useBrands, useCategories, useDuplicateProduct, useProducts, useProductsBulk, useProductsSummary, useTags, useUpdateProduct, wooKeys } from '../queries';
import BulkActionsMenu from '@/ui/BulkActionsMenu.vue';
import ExtensionCell from '@/ui/ExtensionCell.vue';
import { EXTENSION_COLUMN, useListExtensions } from '@/composables/useListExtensions';
import { useRouteFilters } from '../shared/routeFilters';
import { useHiddenColumns } from '../shared/useHiddenColumns';
import { useWooStore } from '../store';
import BulkCategoryModal from './BulkCategoryModal.vue';
import BulkPriceModal from './BulkPriceModal.vue';
import ProductQuickEdit from './ProductQuickEdit.vue';
import ProductVariations from './ProductVariations.vue';
import { categoryOptions, formatDate, labelOf, productName, statusBadges, stockBadge } from './productFormat';

/**
 * The catalog: counters, status tabs, search and filters (kept in the address), quick edit, the
 * variations of a variable product, and bulk actions.
 */

const DEFAULT_FILTERS = {
	status: 'any',
	search: '',
	category: '',
	type: '',
	stock_status: '',
	featured: '',
	low_stock: '',
	tag: '',
	brand: '',
	min_price: '',
	max_price: '',
	page: 1,
	per_page: 20,
	orderby: 'date',
	order: 'desc',
};

type Filters = typeof DEFAULT_FILTERS;

const TOGGLEABLE_COLUMNS = ['categories', 'price', 'stock', 'status', 'date'];

const woo = useWooStore();
const session = useSessionStore();
const confirm = useConfirm();
const toasts = useToasts();

const { filters, setFilters } = useRouteFilters(DEFAULT_FILTERS);
const { hidden, toggle } = useHiddenColumns('fd-products-hidden-columns', (key) => TOGGLEABLE_COLUMNS.includes(key) || key.startsWith(EXTENSION_COLUMN));

const selected = ref<number[]>([]);
const quickEdit = ref<Product | null>(null);
const quickEditOpen = ref(false);
const variationsOf = ref<Product | null>(null);
const variationsOpen = ref(false);
const priceModalOpen = ref(false);
const categoryModal = ref<{ open: boolean; mode: 'add' | 'remove' }>({ open: false, mode: 'add' });

const products = useProducts(() => filters.value);
const summaryQuery = useProductsSummary();
const categoriesQuery = useCategories();
const tagsQuery = useTags();
const brandsQuery = useBrands();
const bulk = useProductsBulk();
const duplicate = useDuplicateProduct();
const updateProduct = useUpdateProduct();

const rows = computed(() => products.data.value?.items ?? []);
// What other plugins add to WooCommerce's list of products.
const extensions = useListExtensions({ list: 'products' }, () => rows.value.map((product) => product.id), { rootKey: wooKeys.productsRoot, onDone: refresh });
const summary = computed(() => summaryQuery.data.value);
const categories = computed(() => categoriesQuery.data.value ?? []);
const categoryChoices = computed(() => categoryOptions(categories.value));
const brandChoices = computed(() => (brandsQuery.data.value ?? []).map((brand) => ({ value: String(brand.id), label: htmlToText(brand.name) })));
const tagChoices = computed(() => (tagsQuery.data.value?.items ?? []).map((tag) => ({ value: String(tag.id), label: htmlToText(tag.name) })));
const badges = statusBadges();
const isTrash = computed(() => filters.value.status === 'trash');
const firstLoad = computed(() => products.isPending.value);

const hasActiveFilters = computed(() => {
	const value = filters.value;

	return Boolean(value.search || value.category || value.type || value.stock_status || value.featured || value.low_stock || value.tag || value.brand || value.min_price || value.max_price);
});

/** Changing anything but the page goes back to the first page; the selection goes with the rows. */
function applyFilters(patch: Partial<Filters>): void {
	selected.value = [];
	setFilters({ ...patch, page: 1 });
}

function refresh(): void {
	selected.value = [];
	void products.refetch();
	void summaryQuery.refetch();
	extensions.refetch();
}

const statusTabs = computed(() => {
	const counts = (summary.value ?? {}) as unknown as Record<string, number | undefined>;

	return [
		{ value: 'any', label: __('All'), badge: counts.total },
		{ value: 'publish', label: __('Published'), badge: counts.publish },
		{ value: 'draft', label: __('Drafts'), badge: counts.draft },
		{ value: 'pending', label: __('Pending'), badge: counts.pending },
		{ value: 'private', label: __('Private'), badge: counts.private },
		{ value: 'trash', label: __('Trash'), badge: counts.trash },
	].filter((tab) => ['any', 'publish', 'draft'].includes(tab.value) || (tab.badge ?? 0) > 0 || filters.value.status === tab.value);
});

const statusTab = computed({ get: () => filters.value.status, set: (status: string) => applyFilters({ status }) });

const statItems = computed<StatItem[]>(() => {
	const value = summary.value;
	const current = filters.value;

	return [
		{ key: 'total', label: __('Total products'), value: (value?.total ?? 0).toLocaleString(), clickable: true, active: current.status === 'any' && !hasActiveFilters.value },
		{ key: 'publish', label: __('Published'), value: (value?.publish ?? 0).toLocaleString(), tone: 'success', clickable: true, active: current.status === 'publish' && !hasActiveFilters.value },
		{ key: 'outofstock', label: __('Out of stock'), value: (value?.outofstock ?? 0).toLocaleString(), tone: value?.outofstock ? 'danger' : 'default', clickable: true, active: current.stock_status === 'outofstock' },
		{ key: 'lowstock', label: __('Low stock'), value: (value?.lowstock ?? 0).toLocaleString(), tone: value?.lowstock ? 'warning' : 'default', clickable: true, active: current.low_stock === '1' },
	];
});

function selectStat(item: StatItem): void {
	const cleared = { ...DEFAULT_FILTERS, per_page: filters.value.per_page, orderby: filters.value.orderby, order: filters.value.order };
	const patches: Record<string, Partial<Filters>> = {
		total: { status: 'any' },
		publish: { status: 'publish' },
		outofstock: { status: 'any', stock_status: 'outofstock' },
		lowstock: { status: 'any', low_stock: '1' },
	};

	applyFilters({ ...cleared, ...patches[item.key] });
}

const editUrl = (product: Product): string => (woo.data.product_editor ? `#/product/${product.id}` : `${session.urls.admin}post.php?post=${product.id}&action=edit`);
const newProductUrl = computed(() => (woo.data.product_editor ? '#/new' : woo.data.urls.new_product));
const typeLabel = (type: string): string => woo.data.product_types.find((option) => option.value === type)?.label ?? type;

async function toggleFeatured(product: Product): Promise<void> {
	await updateProduct.mutateAsync({ id: product.id, data: { featured: !product.featured } });
	toasts.success(product.featured ? __('Removed from featured') : __('Marked as featured'));
}

async function runBulk(action: string, value?: unknown, ids: number[] = selected.value): Promise<void> {
	if (!ids.length) {
		return;
	}

	const result = await bulk.mutateAsync({ ids, action, value });
	const { updated = [], failed = [] } = result ?? {};

	if (updated.length) {
		toasts.success(sprintf(_n('%d product updated', '%d products updated', updated.length), updated.length));
	}

	if (failed.length) {
		toasts.error(failed[0]?.message || '', { title: sprintf(_n('%d product could not be updated', '%d products could not be updated', failed.length), failed.length) });
	}

	refresh();
}

async function confirmBulk(action: 'trash' | 'delete', ids: number[] = selected.value): Promise<void> {
	const permanent = action === 'delete';
	const confirmed = await confirm({
		title: permanent ? __('Delete permanently?') : __('Move to trash?'),
		message: permanent
			? sprintf(_n('%d product will be permanently deleted. This action cannot be undone.', '%d products will be permanently deleted. This action cannot be undone.', ids.length), ids.length)
			: sprintf(_n('%d product will be moved to the trash.', '%d products will be moved to the trash.', ids.length), ids.length),
		confirmLabel: permanent ? __('Delete permanently') : __('Move to trash'),
		danger: true,
	});

	if (confirmed) {
		await runBulk(action, undefined, ids);
	}
}

async function duplicateProduct(product: Product): Promise<void> {
	await duplicate.mutateAsync(product.id);
	toasts.success(__('The copy was saved as a draft.'), { title: __('Product duplicated') });
	refresh();
}

function openQuickEdit(product: Product): void {
	quickEdit.value = product;
	quickEditOpen.value = true;
}

function openVariations(product: Product): void {
	variationsOf.value = product;
	variationsOpen.value = true;
}

function rowActions(product: Product): DropdownItem[] {
	if (product.status === 'trash') {
		return [
			{ id: 'restore', label: __('Restore'), icon: 'undo' },
			{ id: 'sep', label: '', separator: true },
			{ id: 'delete', label: __('Delete permanently'), icon: 'trash', danger: true },
		];
	}

	return [
		{ id: 'edit', label: __('Edit'), icon: 'edit', href: editUrl(product) },
		{ id: 'quick-edit', label: __('Quick edit'), icon: 'cog' },
		...(product.type === 'variable' ? [{ id: 'variations', label: __('Variations'), icon: 'layers' }] : []),
		{ id: 'duplicate', label: __('Duplicate'), icon: 'copy' },
		...(product.permalink ? [{ id: 'view', label: __('View in store'), icon: 'arrow-up-right', href: product.permalink, newTab: true }] : []),
		...(woo.can('delete_products') ? [{ id: 'sep', label: '', separator: true }, { id: 'trash', label: __('Move to trash'), icon: 'trash', danger: true }] : []),
		...extensions.rowActions(product.id),
	];
}

function onRowAction(product: Product, id: string): void {
	const actions: Record<string, () => unknown> = {
		restore: () => runBulk('restore', undefined, [product.id]),
		delete: () => confirmBulk('delete', [product.id]),
		'quick-edit': () => openQuickEdit(product),
		variations: () => openVariations(product),
		duplicate: () => duplicateProduct(product),
		trash: () => runBulk('trash', undefined, [product.id]),
	};

	void actions[id]?.();
}

const allColumns = computed<TableColumn[]>(() => [
	{ key: 'select', label: __('Select'), srOnly: true },
	{ key: 'name', label: __('Product') },
	{ key: 'categories', label: __('Categories'), hideOnMobile: true },
	{ key: 'price', label: __('Price') },
	{ key: 'stock', label: __('Stock') },
	{ key: 'status', label: __('Status') },
	...extensions.columns.value.map<TableColumn>((column) => ({ key: column.slot, label: column.label })),
	{ key: 'date', label: __('Date'), hideOnMobile: true },
	{ key: 'actions', label: __('Actions'), srOnly: true, align: 'right' },
]);

const columns = computed(() => allColumns.value.filter((column) => !hidden.value.includes(column.key)));

const columnItems = computed<DropdownItem[]>(() =>
	allColumns.value
		.filter((column) => TOGGLEABLE_COLUMNS.includes(column.key) || column.key.startsWith(EXTENSION_COLUMN))
		.map((column) => ({ id: column.key, label: column.label, icon: hidden.value.includes(column.key) ? 'minus' : 'check' })),
);

const sortOptions = [
	{ value: 'date:desc', label: __('Newest first') },
	{ value: 'date:asc', label: __('Oldest first') },
	{ value: 'title:asc', label: __('Name, A to Z') },
	{ value: 'title:desc', label: __('Name, Z to A') },
	{ value: 'price:asc', label: __('Price, low to high') },
	{ value: 'price:desc', label: __('Price, high to low') },
];

const sort = computed({
	get: () => `${filters.value.orderby}:${filters.value.order}`,
	set: (value: string) => {
		const [orderby, order] = value.split(':');

		applyFilters({ orderby, order });
	},
});

const statusActions = computed<DropdownItem[]>(() => ['publish', 'draft', 'pending', 'private'].map((status) => ({ id: status, label: badges[status].label })));
const stockActions = computed<DropdownItem[]>(() => woo.stockStatuses.map((option) => ({ id: option.value, label: option.label })));

const moreBulkActions: DropdownItem[] = [
	{ id: 'featured', label: __('Mark as featured'), icon: 'star' },
	{ id: 'unfeatured', label: __('Remove from featured'), icon: 'minus' },
	{ id: 'sep', label: '', separator: true },
	{ id: 'add-category', label: __('Add category'), icon: 'categories' },
	{ id: 'remove-category', label: __('Remove category'), icon: 'categories' },
];

function onMoreBulk(id: string): void {
	if (id === 'featured' || id === 'unfeatured') {
		void runBulk('featured', id === 'featured');
	} else {
		categoryModal.value = { open: true, mode: id === 'add-category' ? 'add' : 'remove' };
	}
}

const pageLinks = computed<DropdownItem[]>(() => [
	// Each view lives at the address WooCommerce registers for it, the one the sidebar links to.
	{ id: 'categories', label: __('Categories'), icon: 'categories', href: woo.data.urls.product_categories },
	{ id: 'tags', label: __('Tags'), icon: 'tag', href: woo.data.urls.product_tags },
	{ id: 'brands', label: __('Brands'), icon: 'diamond', href: woo.data.urls.product_brands },
	{ id: 'attributes', label: __('Attributes'), icon: 'layers', href: woo.data.urls.product_attributes },
	{ id: 'reviews', label: __('Reviews'), icon: 'star', href: woo.data.urls.product_reviews },
	{ id: 'stock', label: __('Stock'), icon: 'package', to: '/stock' },
	...(woo.data.coupons_enabled !== false ? [{ id: 'coupons', label: __('Coupons'), icon: 'gift', href: woo.data.urls.coupons }] : []),
	{ id: 'sep-1', label: '', separator: true },
	{ id: 'import', label: __('Import products'), icon: 'arrow-out-up-square-half', href: woo.data.urls.product_import },
	{ id: 'export', label: __('Export products'), icon: 'arrow-in-down-square-half', href: woo.data.urls.product_export },
	{ id: 'sep-2', label: '', separator: true },
	{ id: 'classic', label: __('Classic products screen'), icon: 'arrow-up-right', href: woo.data.urls.classic_products },
]);

const activeFilters = computed<ActiveFilter[]>(() => {
	const value = filters.value;
	const list: ActiveFilter[] = [];

	if (value.category) list.push({ key: 'category', label: sprintf(__('Category: %s'), labelOf(categoryChoices.value, value.category)) });
	if (value.type) list.push({ key: 'type', label: sprintf(__('Type: %s'), labelOf(woo.data.product_types, value.type)) });
	if (value.stock_status) list.push({ key: 'stock_status', label: sprintf(__('Stock: %s'), labelOf(woo.stockStatuses, value.stock_status)) });
	if (value.low_stock) list.push({ key: 'low_stock', label: __('Low stock') });
	if (value.featured) list.push({ key: 'featured', label: __('Featured only') });
	if (value.tag) list.push({ key: 'tag', label: sprintf(__('Tag: %s'), labelOf(tagChoices.value, value.tag)) });
	if (value.brand) list.push({ key: 'brand', label: sprintf(__('Brand: %s'), labelOf(brandChoices.value, value.brand)) });
	if (value.min_price) list.push({ key: 'min_price', label: sprintf(__('From %s'), woo.price(value.min_price)) });
	if (value.max_price) list.push({ key: 'max_price', label: sprintf(__('Up to %s'), woo.price(value.max_price)) });
	if (value.search) list.push({ key: 'search', label: sprintf(__('Search: %s'), value.search) });

	return list;
});

function clearFilters(): void {
	applyFilters({ ...DEFAULT_FILTERS, status: filters.value.status, per_page: filters.value.per_page, orderby: filters.value.orderby, order: filters.value.order });
}

/* A price bound is applied when the field is left or on Enter, so typing does not fire a request per keystroke. */
const minPrice = ref(filters.value.min_price);
const maxPrice = ref(filters.value.max_price);

watch(
	() => [filters.value.min_price, filters.value.max_price],
	([min, max]) => {
		minPrice.value = min;
		maxPrice.value = max;
	},
);

function applyPrice(key: 'min_price' | 'max_price', value: string | number): void {
	const decimal = woo.toDecimal(String(value));

	if (decimal !== filters.value[key]) {
		applyFilters({ [key]: decimal });
	}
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
		<PageHeader :title="__('Products')" :description="__('Manage your catalog, prices and stock.')">
			<template #actions>
				<Dropdown :items="pageLinks" :label="__('More')" sheet>
					<template #trigger="{ toggle: open, attrs }">
						<Button variant="outline" icon-end="chevron-down" v-bind="attrs" @click="open">{{ __('More') }}</Button>
					</template>
				</Dropdown>
				<Button v-if="woo.can('edit_products')" icon="plus" :href="newProductUrl">{{ __('Add product') }}</Button>
			</template>
		</PageHeader>

		<StatStrip :items="statItems" :loading="summaryQuery.isPending.value" :label="__('Catalog counters')" @select="selectStat" />

		<ListPanel
			:active-filters="activeFilters"
			:selected="selected.length"
			:busy="products.isLoading.value && !firstLoad"
			:total="products.data.value?.total ?? 0"
			:total-pages="products.data.value?.totalPages ?? 0"
			:page="page"
			:per-page="filters.per_page"
			@update:page="page = $event"
			@update:per-page="applyFilters({ per_page: $event })"
			@remove-filter="applyFilters({ [$event]: '' })"
			@clear-filters="clearFilters"
			@clear-selection="selected = []"
		>
			<template #tabs>
				<Tabs v-model="statusTab" :tabs="statusTabs" :label="__('Product status')" />
			</template>
			<template #search>
				<SearchField :model-value="filters.search" :label="__('Search products')" :placeholder="__('Search by name or SKU')" @update:model-value="applyFilters({ search: $event })" />
			</template>
			<template #tools>
				<div class="fd:w-full fd:@xl:w-52">
					<Select v-model="sort" :options="sortOptions" :aria-label="__('Sort by')" />
				</div>
				<Dropdown :items="columnItems" :label="__('Visible columns')" @select="toggle">
					<template #trigger="{ toggle: open, attrs }">
						<IconButton icon="columns" :label="__('Visible columns')" variant="outline" v-bind="attrs" @click="open" />
					</template>
				</Dropdown>
				<IconButton icon="refresh-cw" :label="__('Refresh')" variant="outline" @click="refresh" />
			</template>
			<template #filters>
				<FormField :label="__('Category')">
					<Select :model-value="filters.category" :options="categoryChoices" :placeholder="__('All categories')" @update:model-value="applyFilters({ category: $event })" />
				</FormField>
				<FormField :label="__('Type')">
					<Select :model-value="filters.type" :options="woo.data.product_types" :placeholder="__('All types')" @update:model-value="applyFilters({ type: $event })" />
				</FormField>
				<FormField :label="__('Stock status')">
					<Select :model-value="filters.stock_status" :options="woo.stockStatuses" :placeholder="__('Any stock status')" @update:model-value="applyFilters({ stock_status: $event })" />
				</FormField>
				<FormField :label="__('Tag')">
					<Select :model-value="filters.tag" :options="tagChoices" :placeholder="__('All tags')" @update:model-value="applyFilters({ tag: $event })" />
				</FormField>
				<FormField v-if="brandChoices.length" :label="__('Brand')">
					<Select :model-value="filters.brand" :options="brandChoices" :placeholder="__('All brands')" @update:model-value="applyFilters({ brand: $event })" />
				</FormField>
				<div class="fd:grid fd:grid-cols-2 fd:gap-3">
					<FormField :label="sprintf(__('Min. price (%s)'), woo.currency.symbol)">
						<Input v-model="minPrice" inputmode="decimal" @focusout="applyPrice('min_price', minPrice)" @keydown.enter="applyPrice('min_price', minPrice)" />
					</FormField>
					<FormField :label="sprintf(__('Max. price (%s)'), woo.currency.symbol)">
						<Input v-model="maxPrice" inputmode="decimal" @focusout="applyPrice('max_price', maxPrice)" @keydown.enter="applyPrice('max_price', maxPrice)" />
					</FormField>
				</div>
				<FormField :label="__('Featured only')" inline>
					<Switch :model-value="Boolean(filters.featured)" @update:model-value="applyFilters({ featured: $event ? '1' : '' })" />
				</FormField>
			</template>

			<template #bulk>
				<template v-if="isTrash">
					<Button size="sm" variant="outline" icon="undo" :loading="bulk.isLoading.value" @click="runBulk('restore')">{{ __('Restore') }}</Button>
					<Button size="sm" variant="danger" icon="trash" @click="confirmBulk('delete')">{{ __('Delete permanently') }}</Button>
				</template>
				<template v-else>
					<Dropdown :items="statusActions" :label="__('Status')" align="left" sheet @select="runBulk('status', $event)">
						<template #trigger="{ toggle: open, attrs }">
							<Button size="sm" variant="outline" icon-end="chevron-down" :loading="bulk.isLoading.value" v-bind="attrs" @click="open">{{ __('Status') }}</Button>
						</template>
					</Dropdown>
					<Dropdown :items="stockActions" :label="__('Stock')" align="left" sheet @select="runBulk('stock_status', $event)">
						<template #trigger="{ toggle: open, attrs }">
							<Button size="sm" variant="outline" icon-end="chevron-down" v-bind="attrs" @click="open">{{ __('Stock') }}</Button>
						</template>
					</Dropdown>
					<Button size="sm" variant="outline" icon="tag" @click="priceModalOpen = true">{{ __('Adjust prices') }}</Button>
					<Dropdown :items="moreBulkActions" :label="__('More bulk actions')" align="left" sheet @select="onMoreBulk">
						<template #trigger="{ toggle: open, attrs }">
							<Button size="sm" variant="outline" icon-end="chevron-down" v-bind="attrs" @click="open">{{ __('More') }}</Button>
						</template>
					</Dropdown>
					<BulkActionsMenu :actions="extensions.bulkActions.value" :loading="extensions.isRunning.value" @select="extensions.run($event, selected)" />
					<Button v-if="woo.can('delete_products')" size="sm" variant="danger" icon="trash" @click="confirmBulk('trash')">{{ __('Trash') }}</Button>
				</template>
			</template>

			<div v-if="rows.length" class="fd:flex fd:items-center fd:gap-3 fd:px-4 fd:pt-3 fd:@3xl:px-5">
				<Checkbox v-model="allSelected" :label="__('Select all on this page')" />
			</div>

			<Table :columns="columns" :rows="rows" row-key="id" :loading="firstLoad" :error="products.error.value" :caption="__('Products')">
				<template #cell-select="{ row }">
					<Checkbox :model-value="selected.includes(row.id)" @update:model-value="toggleRow(row.id, $event)">
						<span class="fd:sr-only">{{ sprintf(__('Select %s'), productName(row)) }}</span>
					</Checkbox>
				</template>
				<template #cell-name="{ row }">
					<div class="fd:flex fd:min-w-0 fd:items-center fd:gap-3 fd:text-left fd:@3xl:min-w-64">
						<Thumb :src="row.images?.[0]?.src" />
						<div class="fd:min-w-0">
							<div class="fd:flex fd:items-center fd:gap-1">
								<a :href="editUrl(row)" class="fd:truncate fd:font-medium fd:text-ui-text fd:hover:text-ui-primary">{{ productName(row) }}</a>
								<IconButton
									v-if="row.status !== 'trash'"
									:icon="{ source: 'boxicons', name: 'star', pack: row.featured ? 'filled' : 'basic' }"
									:label="row.featured ? __('Remove from featured') : __('Mark as featured')"
									size="sm"
									:class="row.featured ? 'fd:text-ui-warning' : 'fd:text-ui-muted'"
									@click="toggleFeatured(row)"
								/>
							</div>
							<p class="fd:flex fd:flex-wrap fd:gap-x-2 fd:text-theme-xs fd:text-ui-muted">
								<span v-if="row.sku">{{ __('SKU') }}: {{ row.sku }}</span>
								<span>{{ typeLabel(row.type) }}</span>
								<span v-if="row.variations?.length">{{ sprintf(_n('%d variation', '%d variations', row.variations.length), row.variations.length) }}</span>
							</p>
							<p v-if="extensions.states(row.id).length" class="fd:mt-1 fd:flex fd:flex-wrap fd:gap-1" data-extension-states>
								<Badge v-for="state in extensions.states(row.id)" :key="state">{{ state }}</Badge>
							</p>
						</div>
					</div>
				</template>
				<template #cell-categories="{ row }">
					<span class="fd:line-clamp-2 fd:min-w-32">{{ row.categories?.map((category) => htmlToText(category.name)).join(', ') || '—' }}</span>
				</template>
				<template #cell-price="{ row }">
					<!-- `price_html` is escaped by WooCommerce and carries the sale markup (the struck regular price). -->
					<span v-if="row.price_html" class="fd-price fd:whitespace-nowrap fd:font-medium" v-html="row.price_html" />
					<span v-else class="fd:whitespace-nowrap fd:font-medium">{{ woo.price(row.price) || '—' }}</span>
				</template>
				<template #cell-stock="{ row }">
					<span class="fd:inline-flex fd:flex-col fd:items-end fd:gap-1 fd:@3xl:items-start">
						<Badge :tone="stockBadge(row, woo.data.low_stock_amount).tone">{{ stockBadge(row, woo.data.low_stock_amount).label }}</Badge>
						<span v-if="row.manage_stock && row.stock_quantity !== null" class="fd:text-theme-xs fd:text-ui-muted">{{ sprintf(__('%s in stock'), Number(row.stock_quantity).toLocaleString()) }}</span>
					</span>
				</template>
				<template #cell-status="{ row }">
					<Badge :tone="badges[row.status]?.tone ?? 'neutral'">{{ badges[row.status]?.label ?? row.status }}</Badge>
				</template>
				<template v-for="column in extensions.columns.value" #[`cell-${column.slot}`]="{ row }">
					<ExtensionCell :column="column.key" :html="extensions.cell(row.id, column.key)" :loading="extensions.isLoading.value" />
				</template>
				<template #cell-date="{ row }">
					<span class="fd:whitespace-nowrap">{{ formatDate(row.date_created) }}</span>
				</template>
				<template #cell-actions="{ row }">
					<div class="fd:flex fd:justify-end fd:gap-1">
						<Button v-if="row.type === 'variable' && row.status !== 'trash'" variant="ghost" size="sm" icon="layers" class="fd:@3xl:hidden" @click="openVariations(row)">{{ __('Variations') }}</Button>
						<Dropdown :items="rowActions(row)" :label="sprintf(__('Actions for %s'), productName(row))" sheet @select="onRowAction(row, $event)">
							<template #trigger="{ toggle: open, attrs }">
								<IconButton icon="dots-vertical" :label="sprintf(__('Actions for %s'), productName(row))" v-bind="attrs" @click="open" />
							</template>
						</Dropdown>
					</div>
				</template>
				<template #empty>
					<EmptyState
						icon="package"
						:title="hasActiveFilters ? __('No products match your filters') : __('No products yet')"
						:description="hasActiveFilters ? __('Try adjusting the search or filters.') : __('Create your first product to start selling.')"
					>
						<Button v-if="hasActiveFilters" variant="outline" icon="x" @click="clearFilters">{{ __('Clear filters') }}</Button>
						<Button v-else-if="woo.can('edit_products')" icon="plus" :href="newProductUrl">{{ __('Add product') }}</Button>
					</EmptyState>
				</template>
			</Table>
		</ListPanel>

		<ProductQuickEdit v-model:open="quickEditOpen" :product="quickEdit" :categories="categories" @saved="refresh" />
		<ProductVariations v-model:open="variationsOpen" :product="variationsOf" @updated="summaryQuery.refetch()" />
		<BulkPriceModal v-model:open="priceModalOpen" :count="selected.length" @apply="(value: BulkPriceValue) => runBulk('price', value)" />
		<BulkCategoryModal
			v-model:open="categoryModal.open"
			:mode="categoryModal.mode"
			:options="categoryChoices"
			:count="selected.length"
			@apply="(term: number) => runBulk(categoryModal.mode === 'add' ? 'add_category' : 'remove_category', term)"
		/>
	</div>
</template>
