<script setup lang="ts">
import { useQuery, useQueryCache } from '@pinia/colada';
import { computed, ref } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Notice from '@/ui/Notice.vue';
import Select from '@/ui/Select.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import SidePanel from '../../components/SidePanel.vue';
import { fetchAll, useWooApi } from '../../api';

/** Webhooks: the store calls an address when something happens (an order is created, a product changes). */

interface Webhook {
	id: number;
	name: string;
	status: 'active' | 'paused' | 'disabled';
	topic: string;
	delivery_url: string;
	secret?: string;
}

const { wc } = useWooApi();
const cache = useQueryCache();
const confirm = useConfirm();
const toasts = useToasts();
const KEY = ['woo', 'webhooks'];

const webhooks = useQuery<Webhook[]>({ key: KEY, query: () => fetchAll<Webhook>(wc, 'webhooks') });

const TOPICS = computed(() =>
	[
		['order.created', __('Order created')],
		['order.updated', __('Order updated')],
		['order.deleted', __('Order deleted')],
		['order.restored', __('Order restored')],
		['product.created', __('Product created')],
		['product.updated', __('Product updated')],
		['product.deleted', __('Product deleted')],
		['product.restored', __('Product restored')],
		['customer.created', __('Customer created')],
		['customer.updated', __('Customer updated')],
		['customer.deleted', __('Customer deleted')],
		['coupon.created', __('Coupon created')],
		['coupon.updated', __('Coupon updated')],
		['coupon.deleted', __('Coupon deleted')],
		['coupon.restored', __('Coupon restored')],
	].map(([value, label]) => ({ value, label })),
);
const statuses = [
	{ value: 'active', label: __('Active') },
	{ value: 'paused', label: __('Paused') },
	{ value: 'disabled', label: __('Disabled') },
];

const columns = computed<TableColumn[]>(() => [
	{ key: 'name', label: __('Name') },
	{ key: 'status', label: __('Status') },
	{ key: 'topic', label: __('Topic'), hideOnMobile: true },
	{ key: 'delivery_url', label: __('Delivery URL'), hideOnMobile: true },
	{ key: 'actions', label: __('Actions'), srOnly: true, align: 'right' },
]);

const panelOpen = ref(false);
const saving = ref(false);
const errors = ref<{ name?: string; url?: string }>({});
const draft = ref({ id: 0, name: '', status: 'active', topic: 'order.created', delivery_url: '', secret: '' });

function open(hook: Webhook | null = null): void {
	errors.value = {};
	draft.value = { id: hook?.id ?? 0, name: hook?.name ?? '', status: hook?.status ?? 'active', topic: hook?.topic ?? 'order.created', delivery_url: hook?.delivery_url ?? '', secret: '' };
	panelOpen.value = true;
}

async function save(): Promise<void> {
	errors.value = {
		...(draft.value.name.trim() ? {} : { name: __('Give the webhook a name.') }),
		...(/^https?:\/\//i.test(draft.value.delivery_url.trim()) ? {} : { url: __('Enter a URL starting with http:// or https://.') }),
	};

	if (errors.value.name || errors.value.url) {
		return;
	}

	saving.value = true;

	try {
		const payload = { name: draft.value.name.trim(), status: draft.value.status, topic: draft.value.topic, delivery_url: draft.value.delivery_url.trim(), ...(draft.value.secret ? { secret: draft.value.secret } : {}) };

		await wc.request(draft.value.id ? 'PUT' : 'POST', draft.value.id ? `webhooks/${draft.value.id}` : 'webhooks', payload);
		refreshQueries(cache, KEY);
		toasts.success(draft.value.id ? __('Webhook saved') : __('Webhook created'));
		panelOpen.value = false;
	} catch (failure) {
		toasts.error(errorMessage(failure));
	} finally {
		saving.value = false;
	}
}

async function remove(hook: Webhook): Promise<void> {
	if (!(await confirm({ title: sprintf(__('Delete “%s”?'), hook.name), message: __('The address stops being called.'), confirmLabel: __('Delete'), danger: true }))) {
		return;
	}

	try {
		await wc.request('DELETE', `webhooks/${hook.id}?force=true`);
		refreshQueries(cache, KEY);
		toasts.success(__('Webhook deleted'));
	} catch (failure) {
		toasts.error(errorMessage(failure));
	}
}

const topicLabel = (value: string) => TOPICS.value.find((topic) => topic.value === value)?.label ?? value;
</script>

<template>
	<Card :title="__('Webhooks')" :description="__('The store calls these addresses when something happens.')">
		<template #actions>
			<Button icon="plus" @click="open()">{{ __('Add webhook') }}</Button>
		</template>

		<Notice v-if="webhooks.error.value" tone="error">{{ errorMessage(webhooks.error.value) }}</Notice>
		<Table v-else :columns="columns" :rows="webhooks.data.value ?? []" row-key="id" :loading="webhooks.isPending.value" :caption="__('Webhooks')">
			<template #cell-name="{ row }">
				<button type="button" class="fd:min-h-11 fd:text-left fd:font-medium fd:text-ui-text fd:hover:text-ui-primary" @click="open(row)">{{ row.name }}</button>
			</template>
			<template #cell-status="{ row }">
				<Badge :tone="row.status === 'active' ? 'success' : row.status === 'paused' ? 'warning' : 'neutral'">{{ statuses.find((item) => item.value === row.status)?.label ?? row.status }}</Badge>
			</template>
			<template #cell-topic="{ row }">{{ topicLabel(row.topic) }}</template>
			<template #cell-delivery_url="{ row }"><span class="fd:break-all fd:text-theme-xs">{{ row.delivery_url }}</span></template>
			<template #cell-actions="{ row }">
				<IconButton icon="trash" variant="ghost" :label="sprintf(__('Delete %s'), row.name)" @click="remove(row)" />
			</template>
			<template #empty><EmptyState icon="link" :title="__('No webhooks yet')" /></template>
		</Table>

		<SidePanel v-model:open="panelOpen" :title="draft.id ? __('Edit webhook') : __('Add webhook')">
			<form id="fd-webhook-form" class="fd:flex fd:flex-col fd:gap-5" novalidate @submit.prevent="save">
				<FormField :label="__('Name')" :error="errors.name" required><Input v-model="draft.name" /></FormField>
				<FormField :label="__('Status')"><Select v-model="draft.status" :options="statuses" /></FormField>
				<FormField :label="__('Topic')"><Select v-model="draft.topic" :options="TOPICS" /></FormField>
				<FormField :label="__('Delivery URL')" :error="errors.url" required><Input v-model="draft.delivery_url" type="url" placeholder="https://" /></FormField>
				<FormField :label="__('Secret')" :hint="__('Signs each call so the receiver can trust it. Leave empty to keep the current one.')">
					<Input v-model="draft.secret" type="password" autocomplete="new-password" />
				</FormField>
			</form>
			<template #footer>
				<Button variant="outline" @click="panelOpen = false">{{ __('Cancel') }}</Button>
				<Button type="submit" form="fd-webhook-form" :loading="saving">{{ draft.id ? __('Save changes') : __('Add webhook') }}</Button>
			</template>
		</SidePanel>
	</Card>
</template>
