<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { __, _n, sprintf } from '@/core/i18n';
import { AcfSections } from '@/modules/acf/lazy';
import { SeoFields } from '@/modules/seo/lazy';
import { useSeoSection } from '@/modules/seo/useSeoSection';
import { useAcfSection } from '@/modules/acf/useAcfSection';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Select from '@/ui/Select.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import Textarea from '@/ui/Textarea.vue';
import type { Category } from '@/shared/woo/types';
import SearchField from '../components/SearchField.vue';
import SidePanel from '../components/SidePanel.vue';
import Thumb from '../components/Thumb.vue';
import { useWooApi } from '../api';
import { useBrands, useCategories, useWooMutation, wooKeys } from '../queries';
import { useWooStore } from '../store';
import { categoryTree, type CategoryNode } from './productFormat';

/**
 * A product taxonomy as a tree, with create, edit and delete: categories, or brands (WooCommerce
 * 9.6+), which work the same way under another route.
 */

const props = withDefaults(defineProps<{ taxonomy?: 'categories' | 'brands' }>(), { taxonomy: 'categories' });

const woo = useWooStore();
const { wc } = useWooApi();
const confirm = useConfirm();
const toasts = useToasts();

const brands = computed(() => props.taxonomy === 'brands');
const endpoint = computed(() => `products/${props.taxonomy}`);
const cacheKey = computed(() => (brands.value ? wooKeys.brands : wooKeys.categories));
const text = computed(() =>
	brands.value
		? {
				title: __('Brands'),
				add: __('Add brand'),
				edit: __('Edit brand'),
				search: __('Search brands'),
				parent: __('Parent brand'),
				required: __('The brand name is required.'),
				updated: __('Brand updated'),
				created: __('Brand created'),
				deleted: __('Brand deleted'),
				confirm: __('Delete brand?'),
				confirmMessage: __('Products of this brand will not be deleted.'),
				empty: __('No brands found'),
				filter: 'brand',
				classic: woo.data.urls.classic_product_brands,
			}
		: {
				title: __('Product categories'),
				add: __('Add category'),
				edit: __('Edit category'),
				search: __('Search categories'),
				parent: __('Parent category'),
				required: __('The category name is required.'),
				updated: __('Category updated'),
				created: __('Category created'),
				deleted: __('Category deleted'),
				confirm: __('Delete category?'),
				confirmMessage: __('Products in this category will not be deleted.'),
				empty: __('No categories found'),
				filter: 'category',
				classic: woo.data.urls.classic_product_categories,
			},
);

const categoriesQuery = brands.value ? useBrands() : useCategories();
const search = ref('');
const panelOpen = ref(false);
const nameError = ref('');
const form = reactive({ id: null as number | null, name: '', slug: '', parent: '0', description: '' });

const saveCategory = useWooMutation<Category, { id: number | null; data: Record<string, unknown> }>(
	({ id, data }) => wc.request<Category>(id ? 'PUT' : 'POST', id ? `${endpoint.value}/${id}` : endpoint.value, data),
	() => [cacheKey.value],
);
const deleteCategory = useWooMutation<Category, number>((id) => wc.request<Category>('DELETE', `${endpoint.value}/${id}?force=true`), () => [cacheKey.value]);

const tree = computed(() => categoryTree(categoriesQuery.data.value ?? []));
const rows = computed(() => {
	const term = search.value.trim().toLowerCase();

	return term ? tree.value.filter((category) => category.label.toLowerCase().includes(term) || category.slug.includes(term)) : tree.value;
});

const parentOptions = computed(() => [
	{ value: '0', label: __('None') },
	...tree.value.filter((category) => category.id !== form.id).map((category) => ({ value: String(category.id), label: `${'— '.repeat(category.depth)}${category.label}` })),
]);

const columns = computed<TableColumn[]>(() => [
	{ key: 'name', label: __('Name') },
	{ key: 'slug', label: __('Slug'), hideOnMobile: true },
	{ key: 'count', label: __('Products'), align: 'right' },
	{ key: 'actions', label: __('Actions'), srOnly: true, align: 'right' },
]);

// The fields Advanced Custom Fields adds to these terms; asked while the panel is open.
const acf = useAcfSection(() => (panelOpen.value ? { object: 'term', id: form.id ?? 0, context: { taxonomy: brands.value ? 'product_brand' : 'product_cat' } } : null));

// What the site's SEO plugin stores for the term, when there is one. Its variables read the name and
// the description as the form holds them.
const seo = useSeoSection(
	() => (panelOpen.value ? { object: 'term', id: form.id ?? 0, type: brands.value ? 'product_brand' : 'product_cat' } : null),
	() => ({ title: form.name, content: form.description, slug: form.slug }),
);

function openPanel(category: CategoryNode | null = null): void {
	nameError.value = '';
	Object.assign(form, {
		id: category?.id ?? null,
		name: category?.label ?? '',
		slug: category?.slug ?? '',
		parent: String(category?.parent ?? 0),
		description: category?.description ?? '',
	});
	panelOpen.value = true;
	acf.reset();
}

async function save(): Promise<void> {
	if (!form.name.trim()) {
		nameError.value = text.value.required;
		return;
	}

	nameError.value = '';

	// A custom field that is not valid stops here, before the term is saved without it.
	if (!(await acf.validate())) {
		return;
	}

	const saved = await saveCategory.mutateAsync({ id: form.id, data: { name: form.name.trim(), slug: form.slug.trim(), parent: Number(form.parent) || 0, description: form.description } });

	if (!(await acf.save(saved.id)) || !(await seo.save(saved.id))) {
		return;
	}

	toasts.success(form.id ? text.value.updated : text.value.created);
	panelOpen.value = false;
}

async function remove(category: CategoryNode): Promise<void> {
	if (!(await confirm({ title: text.value.confirm, message: text.value.confirmMessage, confirmLabel: __('Delete'), danger: true }))) {
		return;
	}

	await deleteCategory.mutateAsync(category.id);
	toasts.success(text.value.deleted);
}

const actions = (category: CategoryNode): DropdownItem[] => [
	{ id: 'edit', label: __('Edit'), icon: 'edit' },
	// A link to the products address, which is another document from here: the shell follows it.
	{ id: 'products', label: __('View products'), icon: 'package', href: `${woo.data.urls.products ?? ''}#/?${text.value.filter}=${category.id}` },
	{ id: 'sep', label: '', separator: true },
	{ id: 'delete', label: __('Delete'), icon: 'trash', danger: true },
];

function onAction(category: CategoryNode, id: string): void {
	if (id === 'edit') openPanel(category);
	if (id === 'delete') void remove(category);
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
		<PageHeader :title="text.title">
			<template #actions>
				<Button variant="outline" icon="arrow-up-right" :href="text.classic">{{ __('Classic screen') }}</Button>
				<Button icon="plus" @click="openPanel()">{{ text.add }}</Button>
			</template>
		</PageHeader>

		<Card flush tag="div" class="fd:@container">
			<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3 fd:p-4">
				<div class="fd:w-full fd:@xl:w-80"><SearchField v-model="search" :label="text.search" :delay="150" /></div>
				<p class="fd:text-theme-sm fd:text-ui-muted fd:@xl:ms-auto">{{ brands ? sprintf(_n('%d brand', '%d brands', tree.length), tree.length) : sprintf(_n('%d category', '%d categories', tree.length), tree.length) }}</p>
			</div>
			<div class="fd:border-t fd:border-ui-border">
				<Table :columns="columns" :rows="rows" row-key="id" :loading="categoriesQuery.isPending.value" :error="categoriesQuery.error.value" :caption="text.title">
					<template #cell-name="{ row }">
						<div class="fd:flex fd:items-center fd:gap-3 fd:text-left" :style="{ paddingInlineStart: `${row.depth * 1.5}rem` }">
							<Thumb :src="row.image?.src" :icon="brands ? 'diamond' : 'categories'" size="fd:size-10" />
							<button type="button" class="fd:min-h-11 fd:text-left fd:font-medium fd:text-ui-text fd:hover:text-ui-primary" @click="openPanel(row)">{{ row.label }}</button>
						</div>
					</template>
					<template #cell-count="{ row }">
						<span class="fd:font-medium fd:tabular-nums">{{ Number(row.count).toLocaleString() }}</span>
					</template>
					<template #cell-actions="{ row }">
						<Dropdown :items="actions(row)" :label="sprintf(__('Actions for %s'), row.label)" sheet @select="onAction(row, $event)">
							<template #trigger="{ toggle, attrs }">
								<IconButton icon="dots-vertical" :label="sprintf(__('Actions for %s'), row.label)" v-bind="attrs" @click="toggle" />
							</template>
						</Dropdown>
					</template>
					<template #empty>
						<EmptyState :icon="brands ? 'diamond' : 'categories'" :title="text.empty" />
					</template>
				</Table>
			</div>
		</Card>

		<SidePanel v-model:open="panelOpen" :title="form.id ? text.edit : text.add">
			<form id="fd-category-form" class="fd:flex fd:flex-col fd:gap-5" novalidate @submit.prevent="save">
				<FormField :label="__('Name')" :error="nameError" required><Input v-model="form.name" autofocus /></FormField>
				<FormField :label="__('Slug')" :hint="__('Leave empty to generate it from the name.')"><Input v-model="form.slug" /></FormField>
				<FormField :label="text.parent"><Select v-model="form.parent" :options="parentOptions" /></FormField>
				<FormField :label="__('Description')"><Textarea v-model="form.description" /></FormField>
				<AcfSections v-model="acf.draft.value" :groups="acf.groups.value" :errors="acf.errors.value" :undrawn="acf.undrawn.value" />
				<SeoFields v-if="seo.state.value !== 'none'" :seo="seo" :heading="__('Search engines')" data-testid="term-seo" />
			</form>
			<template #footer>
				<Button variant="outline" @click="panelOpen = false">{{ __('Cancel') }}</Button>
				<Button type="submit" form="fd-category-form" :loading="saveCategory.isLoading.value || acf.busy.value || seo.busy.value">{{ form.id ? __('Save changes') : text.add }}</Button>
			</template>
		</SidePanel>
	</div>
</template>
