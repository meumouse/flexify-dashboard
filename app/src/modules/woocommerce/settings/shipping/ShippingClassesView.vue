<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { computed, reactive, ref } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import Textarea from '@/ui/Textarea.vue';
import SidePanel from '../../components/SidePanel.vue';
import { fetchAll, useWooApi } from '../../api';
import { useWooMutation, wooKeys } from '../../queries';

/**
 * Shipping classes: groups of products that ship at their own cost (bulky items, fragile ones). A
 * flat rate charges per class; the product editor assigns them.
 */

interface ShippingClass {
	id: number;
	name: string;
	slug: string;
	description: string;
	count: number;
}

const { wc } = useWooApi();
const confirm = useConfirm();
const toasts = useToasts();

// Under the editor's key (`wooKeys.shippingClasses`, a list of options), so saving here refreshes both.
const classes = useQuery<ShippingClass[]>({ key: [...wooKeys.shippingClasses, 'full'], query: () => fetchAll<ShippingClass>(wc, 'products/shipping_classes') });

const panelOpen = ref(false);
const nameError = ref('');
const form = reactive({ id: null as number | null, name: '', slug: '', description: '' });

const save = useWooMutation<ShippingClass, { id: number | null; data: Record<string, unknown> }>(
	({ id, data }) => wc.request(id ? 'PUT' : 'POST', id ? `products/shipping_classes/${id}` : 'products/shipping_classes', data),
	[wooKeys.shippingClasses],
);
const remove = useWooMutation<unknown, number>((id) => wc.request('DELETE', `products/shipping_classes/${id}?force=true`), [wooKeys.shippingClasses]);

const columns = computed<TableColumn[]>(() => [
	{ key: 'name', label: __('Shipping class') },
	{ key: 'slug', label: __('Slug'), hideOnMobile: true },
	{ key: 'description', label: __('Description'), hideOnMobile: true },
	{ key: 'count', label: __('Products'), align: 'right' },
	{ key: 'actions', label: __('Actions'), srOnly: true, align: 'right' },
]);

function open(item: ShippingClass | null = null): void {
	nameError.value = '';
	Object.assign(form, { id: item?.id ?? null, name: item ? htmlToText(item.name) : '', slug: item?.slug ?? '', description: item?.description ?? '' });
	panelOpen.value = true;
}

async function submit(): Promise<void> {
	if (!form.name.trim()) {
		nameError.value = __('The shipping class needs a name.');
		return;
	}

	await save.mutateAsync({ id: form.id, data: { name: form.name.trim(), slug: form.slug.trim(), description: form.description } });
	toasts.success(form.id ? __('Shipping class saved') : __('Shipping class created'));
	panelOpen.value = false;
}

async function destroy(item: ShippingClass): Promise<void> {
	const confirmed = await confirm({
		title: sprintf(__('Delete “%s”?'), htmlToText(item.name)),
		message: __('Products in this class go back to no class. Flat rate costs set for it are lost.'),
		confirmLabel: __('Delete'),
		danger: true,
	});

	if (confirmed) {
		await remove.mutateAsync(item.id);
		toasts.success(__('Shipping class deleted'));
	}
}
</script>

<template>
	<Card :title="__('Shipping classes')" :description="__('Group products that ship at their own cost, then price each class in a flat rate.')">
		<template #actions>
			<Button icon="plus" @click="open()">{{ __('Add shipping class') }}</Button>
		</template>

		<Table :columns="columns" :rows="classes.data.value ?? []" row-key="id" :loading="classes.isPending.value" :error="classes.error.value" :caption="__('Shipping classes')">
			<template #cell-name="{ row }">
				<button type="button" class="fd:min-h-11 fd:text-left fd:font-medium fd:text-ui-text fd:hover:text-ui-primary" @click="open(row)">{{ htmlToText(row.name) }}</button>
			</template>
			<template #cell-description="{ row }">{{ row.description || '—' }}</template>
			<template #cell-count="{ row }"><span class="fd:tabular-nums">{{ Number(row.count).toLocaleString() }}</span></template>
			<template #cell-actions="{ row }">
				<IconButton icon="trash" variant="ghost" :label="sprintf(__('Delete %s'), htmlToText(row.name))" @click="destroy(row)" />
			</template>
			<template #empty>
				<EmptyState icon="package" :title="__('No shipping classes yet')" />
			</template>
		</Table>

		<SidePanel v-model:open="panelOpen" :title="form.id ? __('Edit shipping class') : __('Add shipping class')">
			<form id="fd-shipping-class-form" class="fd:flex fd:flex-col fd:gap-5" novalidate @submit.prevent="submit">
				<FormField :label="__('Name')" :error="nameError" required><Input v-model="form.name" /></FormField>
				<FormField :label="__('Slug')" :hint="__('Leave empty to generate it from the name.')"><Input v-model="form.slug" /></FormField>
				<FormField :label="__('Description')"><Textarea v-model="form.description" :rows="3" /></FormField>
			</form>
			<template #footer>
				<Button variant="outline" @click="panelOpen = false">{{ __('Cancel') }}</Button>
				<Button type="submit" form="fd-shipping-class-form" :loading="save.isLoading.value">{{ form.id ? __('Save changes') : __('Add shipping class') }}</Button>
			</template>
		</SidePanel>
	</Card>
</template>
