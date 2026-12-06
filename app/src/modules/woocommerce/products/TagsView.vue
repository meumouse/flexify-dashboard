<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { htmlToText } from '@/core/html';
import { __, _n, sprintf } from '@/core/i18n';
import { AcfSections } from '@/modules/acf/lazy';
import { SeoFields } from '@/modules/seo/lazy';
import { useSeoSection } from '@/modules/seo/useSeoSection';
import { useAcfSection } from '@/modules/acf/useAcfSection';
import Button from '@/ui/Button.vue';
import Checkbox from '@/ui/Checkbox.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import Textarea from '@/ui/Textarea.vue';
import type { Tag } from '@/shared/woo/types';
import ListPanel from '../components/ListPanel.vue';
import SearchField from '../components/SearchField.vue';
import SidePanel from '../components/SidePanel.vue';
import { useWooApi } from '../api';
import { useTags, useWooMutation, wooKeys } from '../queries';
import { useWooStore } from '../store';

/** Product tags: a paginated list, a side panel to create and edit, and bulk delete. */

const woo = useWooStore();
const { wc } = useWooApi();
const confirm = useConfirm();
const toasts = useToasts();

const search = ref('');
const page = ref(1);
const perPage = ref(20);
const selected = ref<number[]>([]);
const panelOpen = ref(false);
const nameError = ref('');
const form = reactive({ id: null as number | null, name: '', slug: '', description: '' });

const query = useTags(() => ({ page: page.value, per_page: perPage.value, search: search.value, orderby: 'name', hide_empty: 'false', _fields: 'id,name,slug,description,count' }));
const rows = computed(() => query.data.value?.items ?? []);

const saveTag = useWooMutation<Tag, { id: number | null; data: Record<string, unknown> }>(
	({ id, data }) => wc.request<Tag>(id ? 'PUT' : 'POST', id ? `products/tags/${id}` : 'products/tags', data),
	[wooKeys.tagsRoot],
);
const deleteTags = useWooMutation<unknown, number[]>((ids) => wc.request('POST', 'products/tags/batch', { delete: ids }), [wooKeys.tagsRoot]);

const columns = computed<TableColumn[]>(() => [
	{ key: 'select', label: __('Select'), srOnly: true },
	{ key: 'name', label: __('Name') },
	{ key: 'slug', label: __('Slug'), hideOnMobile: true },
	{ key: 'count', label: __('Products'), align: 'right' },
	{ key: 'actions', label: __('Actions'), srOnly: true, align: 'right' },
]);

// The fields Advanced Custom Fields adds to these terms; asked while the panel is open.
const acf = useAcfSection(() => (panelOpen.value ? { object: 'term', id: form.id ?? 0, context: { taxonomy: 'product_tag' } } : null));

// What the site's SEO plugin stores for the term, when there is one. Its variables read the name and
// the description as the form holds them.
const seo = useSeoSection(
	() => (panelOpen.value ? { object: 'term', id: form.id ?? 0, type: 'product_tag' } : null),
	() => ({ title: form.name, content: form.description, slug: form.slug }),
);

function openPanel(tag: Tag | null = null): void {
	nameError.value = '';
	Object.assign(form, { id: tag?.id ?? null, name: tag ? htmlToText(tag.name) : '', slug: tag?.slug ?? '', description: tag?.description ?? '' });
	panelOpen.value = true;
	acf.reset();
}

async function save(): Promise<void> {
	if (!form.name.trim()) {
		nameError.value = __('The tag name is required.');
		return;
	}

	nameError.value = '';

	// A custom field that is not valid stops here, before the term is saved without it.
	if (!(await acf.validate())) {
		return;
	}

	const saved = await saveTag.mutateAsync({ id: form.id, data: { name: form.name.trim(), slug: form.slug.trim(), description: form.description } });

	if (!(await acf.save(saved.id)) || !(await seo.save(saved.id))) {
		return;
	}

	toasts.success(form.id ? __('Tag updated') : __('Tag created'));
	panelOpen.value = false;
}

async function remove(ids: number[]): Promise<void> {
	const confirmed = await confirm({
		title: __('Delete tags?'),
		message: sprintf(_n('%d tag will be deleted. Products will not be deleted.', '%d tags will be deleted. Products will not be deleted.', ids.length), ids.length),
		confirmLabel: __('Delete'),
		danger: true,
	});

	if (!confirmed) {
		return;
	}

	await deleteTags.mutateAsync(ids);
	toasts.success(__('Tags deleted'));
	selected.value = [];
}

const actions = (tag: Tag): DropdownItem[] => [
	{ id: 'edit', label: __('Edit'), icon: 'edit' },
	// A link to the products address, which is another document from here: the shell follows it.
	{ id: 'products', label: __('View products'), icon: 'package', href: `${woo.data.urls.products ?? ''}#/?tag=${tag.id}` },
	{ id: 'sep', label: '', separator: true },
	{ id: 'delete', label: __('Delete'), icon: 'trash', danger: true },
];

function onAction(tag: Tag, id: string): void {
	if (id === 'edit') openPanel(tag);
	if (id === 'delete') void remove([tag.id]);
}

function toggleRow(id: number, on: boolean): void {
	selected.value = on ? [...new Set([...selected.value, id])] : selected.value.filter((item) => item !== id);
}

function setSearch(value: string): void {
	search.value = value;
	page.value = 1;
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
		<PageHeader :title="__('Product tags')">
			<template #actions>
				<Button variant="outline" icon="arrow-up-right" :href="woo.data.urls.classic_product_tags">{{ __('Classic screen') }}</Button>
				<Button icon="plus" @click="openPanel()">{{ __('Add tag') }}</Button>
			</template>
		</PageHeader>

		<ListPanel
			:selected="selected.length"
			:busy="query.isLoading.value && !query.isPending.value"
			:total="query.data.value?.total ?? 0"
			:total-pages="query.data.value?.totalPages ?? 0"
			:page="page"
			:per-page="perPage"
			@update:page="page = $event"
			@update:per-page="(perPage = $event), (page = 1)"
			@clear-selection="selected = []"
		>
			<template #search>
				<SearchField :model-value="search" :label="__('Search tags')" @update:model-value="setSearch" />
			</template>
			<template #bulk>
				<Button size="sm" variant="danger" icon="trash" @click="remove(selected)">{{ __('Delete') }}</Button>
			</template>

			<Table :columns="columns" :rows="rows" row-key="id" :loading="query.isPending.value" :error="query.error.value" :caption="__('Product tags')">
				<template #cell-select="{ row }">
					<Checkbox :model-value="selected.includes(row.id)" @update:model-value="toggleRow(row.id, $event)">
						<span class="fd:sr-only">{{ sprintf(__('Select %s'), htmlToText(row.name)) }}</span>
					</Checkbox>
				</template>
				<template #cell-name="{ row }">
					<button type="button" class="fd:min-h-11 fd:text-left fd:font-medium fd:text-ui-text fd:hover:text-ui-primary" @click="openPanel(row)">{{ htmlToText(row.name) }}</button>
				</template>
				<template #cell-count="{ row }">
					<span class="fd:font-medium fd:tabular-nums">{{ Number(row.count).toLocaleString() }}</span>
				</template>
				<template #cell-actions="{ row }">
					<Dropdown :items="actions(row)" :label="sprintf(__('Actions for %s'), htmlToText(row.name))" sheet @select="onAction(row, $event)">
						<template #trigger="{ toggle, attrs }">
							<IconButton icon="dots-vertical" :label="sprintf(__('Actions for %s'), htmlToText(row.name))" v-bind="attrs" @click="toggle" />
						</template>
					</Dropdown>
				</template>
				<template #empty>
					<EmptyState icon="tag" :title="search ? __('No tags match your search') : __('No tags yet')" />
				</template>
			</Table>
		</ListPanel>

		<SidePanel v-model:open="panelOpen" :title="form.id ? __('Edit tag') : __('Add tag')">
			<form id="fd-tag-form" class="fd:flex fd:flex-col fd:gap-5" novalidate @submit.prevent="save">
				<FormField :label="__('Name')" :error="nameError" required><Input v-model="form.name" autofocus /></FormField>
				<FormField :label="__('Slug')" :hint="__('Leave empty to generate it from the name.')"><Input v-model="form.slug" /></FormField>
				<FormField :label="__('Description')"><Textarea v-model="form.description" /></FormField>
				<AcfSections v-model="acf.draft.value" :groups="acf.groups.value" :errors="acf.errors.value" :undrawn="acf.undrawn.value" />
				<SeoFields v-if="seo.state.value !== 'none'" :seo="seo" :heading="__('Search engines')" data-testid="term-seo" />
			</form>
			<template #footer>
				<Button variant="outline" @click="panelOpen = false">{{ __('Cancel') }}</Button>
				<Button type="submit" form="fd-tag-form" :loading="saveTag.isLoading.value || acf.busy.value || seo.busy.value">{{ form.id ? __('Save changes') : __('Add tag') }}</Button>
			</template>
		</SidePanel>
	</div>
</template>
