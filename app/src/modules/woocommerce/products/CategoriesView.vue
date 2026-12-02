<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { __, _n, sprintf } from '@/core/i18n';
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
import { useCategories, useWooMutation, wooKeys } from '../queries';
import { useGoBack } from '../shared/routeFilters';
import { useWooStore } from '../store';
import { categoryTree, type CategoryNode } from './productFormat';

/** The category tree, with create, edit and delete. */

const woo = useWooStore();
const { wc } = useWooApi();
const router = useRouter();
const goBack = useGoBack();
const confirm = useConfirm();
const toasts = useToasts();

const categoriesQuery = useCategories();
const search = ref('');
const panelOpen = ref(false);
const nameError = ref('');
const form = reactive({ id: null as number | null, name: '', slug: '', parent: '0', description: '' });

const saveCategory = useWooMutation<Category, { id: number | null; data: Record<string, unknown> }>(
	({ id, data }) => wc.request<Category>(id ? 'PUT' : 'POST', id ? `products/categories/${id}` : 'products/categories', data),
	[wooKeys.categories],
);
const deleteCategory = useWooMutation<Category, number>((id) => wc.request<Category>('DELETE', `products/categories/${id}?force=true`), [wooKeys.categories]);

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
}

async function save(): Promise<void> {
	if (!form.name.trim()) {
		nameError.value = __('The category name is required.');
		return;
	}

	nameError.value = '';
	await saveCategory.mutateAsync({ id: form.id, data: { name: form.name.trim(), slug: form.slug.trim(), parent: Number(form.parent) || 0, description: form.description } });
	toasts.success(form.id ? __('Category updated') : __('Category created'));
	panelOpen.value = false;
}

async function remove(category: CategoryNode): Promise<void> {
	if (!(await confirm({ title: __('Delete category?'), message: __('Products in this category will not be deleted.'), confirmLabel: __('Delete'), danger: true }))) {
		return;
	}

	await deleteCategory.mutateAsync(category.id);
	toasts.success(__('Category deleted'));
}

const actions = (): DropdownItem[] => [
	{ id: 'edit', label: __('Edit'), icon: 'edit' },
	{ id: 'products', label: __('View products'), icon: 'package' },
	{ id: 'sep', label: '', separator: true },
	{ id: 'delete', label: __('Delete'), icon: 'trash', danger: true },
];

function onAction(category: CategoryNode, id: string): void {
	if (id === 'edit') openPanel(category);
	if (id === 'products') void router.push({ path: '/', query: { category: String(category.id) } });
	if (id === 'delete') void remove(category);
}
</script>

<template>
	<div class="flex flex-col gap-6 @container">
		<PageHeader :title="__('Product categories')" back @back="goBack('/')">
			<template #actions>
				<Button variant="outline" icon="arrow-up-right" :href="woo.data.urls.product_categories">{{ __('Classic screen') }}</Button>
				<Button icon="plus" @click="openPanel()">{{ __('Add category') }}</Button>
			</template>
		</PageHeader>

		<Card flush tag="div" class="@container">
			<div class="flex flex-wrap items-center gap-3 p-4">
				<div class="w-full @xl:w-80"><SearchField v-model="search" :label="__('Search categories')" :delay="150" /></div>
				<p class="text-theme-sm text-ui-muted @xl:ms-auto">{{ sprintf(_n('%d category', '%d categories', tree.length), tree.length) }}</p>
			</div>
			<div class="border-t border-ui-border">
				<Table :columns="columns" :rows="rows" row-key="id" :loading="categoriesQuery.isPending.value" :error="categoriesQuery.error.value" :caption="__('Product categories')">
					<template #cell-name="{ row }">
						<div class="flex items-center gap-3 text-left" :style="{ paddingInlineStart: `${row.depth * 1.5}rem` }">
							<Thumb :src="row.image?.src" icon="categories" size="size-10" />
							<button type="button" class="min-h-11 text-left font-medium text-ui-text hover:text-ui-primary" @click="openPanel(row)">{{ row.label }}</button>
						</div>
					</template>
					<template #cell-count="{ row }">
						<span class="font-medium tabular-nums">{{ Number(row.count).toLocaleString() }}</span>
					</template>
					<template #cell-actions="{ row }">
						<Dropdown :items="actions()" :label="sprintf(__('Actions for %s'), row.label)" sheet @select="onAction(row, $event)">
							<template #trigger="{ toggle, attrs }">
								<IconButton icon="dots-vertical" :label="sprintf(__('Actions for %s'), row.label)" v-bind="attrs" @click="toggle" />
							</template>
						</Dropdown>
					</template>
					<template #empty>
						<EmptyState icon="categories" :title="__('No categories found')" />
					</template>
				</Table>
			</div>
		</Card>

		<SidePanel v-model:open="panelOpen" :title="form.id ? __('Edit category') : __('Add category')">
			<form id="fd-category-form" class="flex flex-col gap-5" novalidate @submit.prevent="save">
				<FormField :label="__('Name')" :error="nameError" required><Input v-model="form.name" autofocus /></FormField>
				<FormField :label="__('Slug')" :hint="__('Leave empty to generate it from the name.')"><Input v-model="form.slug" /></FormField>
				<FormField :label="__('Parent category')"><Select v-model="form.parent" :options="parentOptions" /></FormField>
				<FormField :label="__('Description')"><Textarea v-model="form.description" /></FormField>
			</form>
			<template #footer>
				<Button variant="outline" @click="panelOpen = false">{{ __('Cancel') }}</Button>
				<Button type="submit" form="fd-category-form" :loading="saveCategory.isLoading.value">{{ form.id ? __('Save changes') : __('Add category') }}</Button>
			</template>
		</SidePanel>
	</div>
</template>
