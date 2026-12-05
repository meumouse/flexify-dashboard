<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { __, _n, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import Icon from '@/ui/icons/Icon.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import type { Attribute, AttributeTerm } from '@/shared/woo/types';
import SidePanel from '../components/SidePanel.vue';
import { fetchAll, useWooApi } from '../api';
import { useAttributes, useWooMutation, wooKeys } from '../queries';
import { useGoBack } from '../shared/routeFilters';

/**
 * Global attributes and their values.
 *
 * The values load in one go inside the side panel instead of a cached query, because the panel edits
 * the list in place and only ever shows one attribute at a time.
 */

const { wc } = useWooApi();
const goBack = useGoBack();
const confirm = useConfirm();
const toasts = useToasts();

const attributesQuery = useAttributes();
const editorOpen = ref(false);
const nameError = ref('');
const form = reactive({ id: null as number | null, name: '', slug: '', order_by: 'menu_order', has_archives: false });

const terms = reactive({ open: false, attribute: null as Attribute | null, items: [] as AttributeTerm[], loading: false });
const newTerm = ref('');
const editingTerm = ref<{ id: number; name: string } | null>(null);

const orderOptions = [
	{ value: 'menu_order', label: __('Custom ordering') },
	{ value: 'name', label: __('Name') },
	{ value: 'name_num', label: __('Name (numeric)') },
	{ value: 'id', label: __('Term ID') },
];

const orderLabel = (value: string): string => orderOptions.find((option) => option.value === value)?.label ?? value;

const saveAttribute = useWooMutation<Attribute, { id: number | null; data: Record<string, unknown> }>(
	({ id, data }) => wc.request<Attribute>(id ? 'PUT' : 'POST', id ? `products/attributes/${id}` : 'products/attributes', data),
	[wooKeys.attributes],
);
const deleteAttribute = useWooMutation<Attribute, number>((id) => wc.request<Attribute>('DELETE', `products/attributes/${id}?force=true`), [wooKeys.attributes]);

const columns = computed<TableColumn[]>(() => [
	{ key: 'name', label: __('Name') },
	{ key: 'slug', label: __('Slug') },
	{ key: 'order_by', label: __('Default sort order'), hideOnMobile: true },
	{ key: 'has_archives', label: __('Archives'), hideOnMobile: true },
	{ key: 'actions', label: __('Actions'), srOnly: true, align: 'right' },
]);

function openEditor(attribute: Attribute | null = null): void {
	nameError.value = '';
	Object.assign(
		form,
		attribute
			? { id: attribute.id, name: attribute.name, slug: attribute.slug.replace(/^pa_/, ''), order_by: attribute.order_by, has_archives: attribute.has_archives }
			: { id: null, name: '', slug: '', order_by: 'menu_order', has_archives: false },
	);
	editorOpen.value = true;
}

async function save(): Promise<void> {
	if (!form.name.trim()) {
		nameError.value = __('The attribute name is required.');
		return;
	}

	nameError.value = '';

	const data: Record<string, unknown> = { name: form.name.trim(), order_by: form.order_by, has_archives: form.has_archives };

	if (form.slug.trim()) {
		data.slug = form.slug.trim();
	}

	await saveAttribute.mutateAsync({ id: form.id, data });
	toasts.success(form.id ? __('Attribute updated') : __('Attribute created'));
	editorOpen.value = false;
}

async function removeAttribute(attribute: Attribute): Promise<void> {
	const confirmed = await confirm({
		title: __('Delete attribute?'),
		message: sprintf(__('“%s” and all of its values will be removed from every product.'), attribute.name),
		confirmLabel: __('Delete'),
		danger: true,
	});

	if (confirmed) {
		await deleteAttribute.mutateAsync(attribute.id);
		toasts.success(__('Attribute deleted'));
	}
}

async function openTerms(attribute: Attribute): Promise<void> {
	Object.assign(terms, { open: true, attribute, items: [], loading: true });
	newTerm.value = '';
	editingTerm.value = null;

	try {
		terms.items = await fetchAll<AttributeTerm>(wc, `products/attributes/${attribute.id}/terms`, { _fields: 'id,name,slug,count' }, 20);
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		terms.loading = false;
	}
}

/** Term writes act on the open list directly; a failure is said and the list stays as it was. */
async function termRequest<T>(run: () => Promise<T>): Promise<T | null> {
	try {
		return await run();
	} catch (error) {
		toasts.error(errorMessage(error));

		return null;
	}
}

async function addTerm(): Promise<void> {
	const name = newTerm.value.trim();

	if (!name || !terms.attribute) {
		return;
	}

	const created = await termRequest(() => wc.request<AttributeTerm>('POST', `products/attributes/${terms.attribute!.id}/terms`, { name }));

	if (created) {
		terms.items = [...terms.items, created];
		newTerm.value = '';
	}
}

async function saveTerm(term: AttributeTerm): Promise<void> {
	const name = editingTerm.value?.name.trim();

	if (!name || name === term.name || !terms.attribute) {
		editingTerm.value = null;
		return;
	}

	const updated = await termRequest(() => wc.request<AttributeTerm>('PUT', `products/attributes/${terms.attribute!.id}/terms/${term.id}`, { name }));

	if (updated) {
		terms.items = terms.items.map((item) => (item.id === term.id ? { ...item, ...updated } : item));
	}

	editingTerm.value = null;
}

async function removeTerm(term: AttributeTerm): Promise<void> {
	if (!terms.attribute) {
		return;
	}

	const confirmed = await confirm({
		title: __('Delete value?'),
		message: sprintf(__('“%s” will be removed from every product that uses it.'), term.name),
		confirmLabel: __('Delete'),
		danger: true,
	});

	if (confirmed && (await termRequest(() => wc.request('DELETE', `products/attributes/${terms.attribute!.id}/terms/${term.id}?force=true`))) !== null) {
		terms.items = terms.items.filter((item) => item.id !== term.id);
	}
}

const actions = (): DropdownItem[] => [
	{ id: 'terms', label: __('Manage values'), icon: 'list' },
	{ id: 'edit', label: __('Edit'), icon: 'edit' },
	{ id: 'sep', label: '', separator: true },
	{ id: 'delete', label: __('Delete'), icon: 'trash', danger: true },
];

function onAction(attribute: Attribute, id: string): void {
	if (id === 'terms') void openTerms(attribute);
	if (id === 'edit') openEditor(attribute);
	if (id === 'delete') void removeAttribute(attribute);
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
		<PageHeader :title="__('Attributes')" :description="__('Global attributes such as size or color can be reused across products and variations.')" back @back="goBack('/')">
			<template #actions>
				<Button icon="plus" @click="openEditor()">{{ __('Add attribute') }}</Button>
			</template>
		</PageHeader>

		<Card flush tag="div" class="fd:@container">
			<Table :columns="columns" :rows="attributesQuery.data.value ?? []" row-key="id" :loading="attributesQuery.isPending.value" :error="attributesQuery.error.value" :caption="__('Attributes')">
				<template #cell-name="{ row }">
					<button type="button" class="fd:min-h-11 fd:text-left fd:font-medium fd:text-ui-text fd:hover:text-ui-primary" @click="openTerms(row)">{{ row.name }}</button>
				</template>
				<template #cell-slug="{ row }">
					<code class="fd:rounded-sm fd:bg-ui-surface-muted fd:px-1.5 fd:py-0.5 fd:text-theme-xs fd:text-ui-muted">{{ row.slug }}</code>
				</template>
				<template #cell-order_by="{ row }">{{ orderLabel(row.order_by) }}</template>
				<template #cell-has_archives="{ row }">
					<Icon :icon="row.has_archives ? 'check' : 'minus'" :label="row.has_archives ? __('Yes') : __('No')" :class="row.has_archives ? 'fd:text-ui-success' : 'fd:text-ui-muted'" />
				</template>
				<template #cell-actions="{ row }">
					<Dropdown :items="actions()" :label="sprintf(__('Actions for %s'), row.name)" sheet @select="onAction(row, $event)">
						<template #trigger="{ toggle, attrs }">
							<IconButton icon="dots-vertical" :label="sprintf(__('Actions for %s'), row.name)" v-bind="attrs" @click="toggle" />
						</template>
					</Dropdown>
				</template>
				<template #empty>
					<EmptyState icon="layers" :title="__('No attributes yet')" :description="__('Create attributes to describe and vary your products.')" />
				</template>
			</Table>
		</Card>

		<SidePanel v-model:open="editorOpen" :title="form.id ? __('Edit attribute') : __('Add attribute')">
			<form id="fd-attribute-form" class="fd:flex fd:flex-col fd:gap-5" novalidate @submit.prevent="save">
				<FormField :label="__('Name')" :error="nameError" required><Input v-model="form.name" autofocus /></FormField>
				<FormField :label="__('Slug')" :hint="__('Unique identifier with up to 28 characters.')"><Input v-model="form.slug" :maxlength="28" /></FormField>
				<FormField :label="__('Default sort order')"><Select v-model="form.order_by" :options="orderOptions" /></FormField>
				<Checkbox v-model="form.has_archives" :label="__('Enable archives')" :description="__('Create a page listing the products with each value.')" />
			</form>
			<template #footer>
				<Button variant="outline" @click="editorOpen = false">{{ __('Cancel') }}</Button>
				<Button type="submit" form="fd-attribute-form" :loading="saveAttribute.isLoading.value">{{ __('Save attribute') }}</Button>
			</template>
		</SidePanel>

		<SidePanel v-model:open="terms.open" :title="terms.attribute?.name ?? __('Values')">
			<p class="fd:mb-4 fd:text-theme-sm fd:text-ui-muted">{{ __('Values available for this attribute.') }}</p>
			<form class="fd:mb-5 fd:flex fd:gap-2" @submit.prevent="addTerm">
				<div class="fd:min-w-0 fd:flex-1"><Input v-model="newTerm" :aria-label="__('New value')" :placeholder="__('New value')" /></div>
				<Button type="submit" icon="plus">{{ __('Add') }}</Button>
			</form>
			<Skeleton v-if="terms.loading" :lines="5" height="2.75rem" />
			<p v-else-if="!terms.items.length" class="fd:text-center fd:text-theme-sm fd:text-ui-muted">{{ __('No values yet.') }}</p>
			<ul v-else class="fd:divide-y fd:divide-ui-border fd:rounded-xl fd:border fd:border-ui-border">
				<li v-for="term in terms.items" :key="term.id" class="fd:flex fd:items-center fd:gap-2 fd:px-3 fd:py-2">
					<form v-if="editingTerm?.id === term.id" class="fd:flex fd:flex-1 fd:items-center fd:gap-2" @submit.prevent="saveTerm(term)">
						<div class="fd:min-w-0 fd:flex-1"><Input v-model="editingTerm.name" size="sm" :aria-label="__('Value name')" autofocus /></div>
						<IconButton type="submit" icon="check" :label="__('Save')" variant="primary" />
						<IconButton icon="x" :label="__('Cancel')" @click="editingTerm = null" />
					</form>
					<template v-else>
						<span class="fd:min-w-0 fd:flex-1 fd:truncate fd:text-theme-sm fd:text-ui-text">{{ term.name }}</span>
						<span class="fd:text-theme-xs fd:text-ui-muted">{{ sprintf(_n('%d product', '%d products', term.count || 0), term.count || 0) }}</span>
						<IconButton icon="edit" :label="sprintf(__('Rename %s'), term.name)" @click="editingTerm = { id: term.id, name: term.name }" />
						<IconButton icon="trash" :label="sprintf(__('Delete %s'), term.name)" @click="removeTerm(term)" />
					</template>
				</li>
			</ul>
		</SidePanel>
	</div>
</template>
