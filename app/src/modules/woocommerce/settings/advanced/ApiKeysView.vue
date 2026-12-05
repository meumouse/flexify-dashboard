<script setup lang="ts">
import { useQuery, useQueryCache } from '@pinia/colada';
import { computed, reactive, ref } from 'vue';
import { useApi } from '@/core/api';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import { useSessionStore } from '@/stores/session';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import CopyValue from '@/ui/CopyValue.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Modal from '@/ui/Modal.vue';
import Notice from '@/ui/Notice.vue';
import Select from '@/ui/Select.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import SidePanel from '../../components/SidePanel.vue';
import { useWooApi } from '../../api';
import { formatDate } from '../../orders/orderFormat';

/**
 * REST API keys: who they act as, what they may do, when they were last used; created (the secret
 * is shown once, as WooCommerce stores the key hashed), changed and revoked.
 */

interface ApiKey {
	id: number;
	description: string;
	permissions: 'read' | 'write' | 'read_write';
	truncated_key: string;
	last_access: string | null;
	user: { id: number; name: string } | null;
}

const { fd } = useWooApi();
const { wp } = useApi();
const session = useSessionStore();
const cache = useQueryCache();
const confirm = useConfirm();
const toasts = useToasts();
const KEY = ['woo', 'api-keys'];

const keys = useQuery<ApiKey[]>({ key: KEY, query: () => fd('GET', 'api-keys') });
const users = useQuery<{ id: number; name: string }[]>({ key: ['wp', 'users', 'key-owners'], query: () => wp.request('GET', 'users?per_page=100&context=edit&_fields=id,name') });

const permissionOptions = [
	{ value: 'read', label: __('Read') },
	{ value: 'write', label: __('Write') },
	{ value: 'read_write', label: __('Read/Write') },
];
const userOptions = computed(() => (users.data.value ?? []).map((user) => ({ value: String(user.id), label: user.name })));

const columns = computed<TableColumn[]>(() => [
	{ key: 'description', label: __('Description') },
	{ key: 'truncated_key', label: __('Consumer key ending in'), hideOnMobile: true },
	{ key: 'user', label: __('User'), hideOnMobile: true },
	{ key: 'permissions', label: __('Permissions') },
	{ key: 'last_access', label: __('Last access'), hideOnMobile: true },
	{ key: 'actions', label: __('Actions'), srOnly: true, align: 'right' },
]);

const panelOpen = ref(false);
const saving = ref(false);
const error = ref('');
const form = reactive({ id: 0, description: '', user_id: String(session.user.id ?? ''), permissions: 'read' });
const created = ref<{ consumer_key: string; consumer_secret: string } | null>(null);
const createdOpen = computed({ get: () => created.value !== null, set: (value: boolean) => !value && (created.value = null) });

function open(key: ApiKey | null = null): void {
	error.value = '';
	Object.assign(form, { id: key?.id ?? 0, description: key?.description ?? '', user_id: String(key?.user?.id ?? session.user.id ?? ''), permissions: key?.permissions ?? 'read' });
	panelOpen.value = true;
}

async function save(): Promise<void> {
	if (!form.description.trim()) {
		error.value = __('Describe what the key is for.');
		return;
	}

	saving.value = true;

	try {
		if (form.id) {
			await fd('PUT', `api-keys/${form.id}`, { description: form.description.trim(), permissions: form.permissions });
			toasts.success(__('Key saved'));
		} else {
			created.value = await fd('POST', 'api-keys', { description: form.description.trim(), user_id: Number(form.user_id), permissions: form.permissions });
		}

		panelOpen.value = false;
		refreshQueries(cache, KEY);
	} catch (failure) {
		toasts.error(errorMessage(failure));
	} finally {
		saving.value = false;
	}
}

async function revoke(key: ApiKey): Promise<void> {
	if (!(await confirm({ title: sprintf(__('Revoke “%s”?'), key.description), message: __('Apps using this key lose access right away.'), confirmLabel: __('Revoke'), danger: true }))) {
		return;
	}

	try {
		await fd('DELETE', `api-keys/${key.id}`);
		refreshQueries(cache, KEY);
		toasts.success(__('Key revoked'));
	} catch (failure) {
		toasts.error(errorMessage(failure));
	}
}

const permissionLabel = (value: string) => permissionOptions.find((option) => option.value === value)?.label ?? value;
</script>

<template>
	<Card :title="__('REST API keys')" :description="__('Keys let other apps use the store through the WooCommerce REST API.')">
		<template #actions>
			<Button icon="plus" @click="open()">{{ __('Add key') }}</Button>
		</template>

		<Notice v-if="keys.error.value" tone="error">{{ errorMessage(keys.error.value) }}</Notice>
		<Table v-else :columns="columns" :rows="keys.data.value ?? []" row-key="id" :loading="keys.isPending.value" :caption="__('REST API keys')">
			<template #cell-description="{ row }">
				<button type="button" class="fd:min-h-11 fd:text-left fd:font-medium fd:text-ui-text fd:hover:text-ui-primary" @click="open(row)">{{ row.description }}</button>
			</template>
			<template #cell-truncated_key="{ row }"><code class="fd:text-theme-xs">{{ row.truncated_key }}</code></template>
			<template #cell-user="{ row }">{{ row.user?.name ?? '—' }}</template>
			<template #cell-permissions="{ row }"><Badge :tone="row.permissions === 'read' ? 'neutral' : 'warning'">{{ permissionLabel(row.permissions) }}</Badge></template>
			<template #cell-last_access="{ row }">{{ row.last_access ? formatDate(row.last_access, true) : __('Never') }}</template>
			<template #cell-actions="{ row }">
				<IconButton icon="trash" variant="ghost" :label="sprintf(__('Revoke %s'), row.description)" @click="revoke(row)" />
			</template>
			<template #empty><EmptyState icon="key" :title="__('No keys yet')" /></template>
		</Table>

		<SidePanel v-model:open="panelOpen" :title="form.id ? __('Edit key') : __('Add key')">
			<form id="fd-api-key-form" class="fd:flex fd:flex-col fd:gap-5" novalidate @submit.prevent="save">
				<FormField :label="__('Description')" :error="error" required><Input v-model="form.description" /></FormField>
				<FormField v-if="!form.id" :label="__('User')" :hint="__('The key acts as this user, with what they may do.')">
					<Select v-model="form.user_id" :options="userOptions" />
				</FormField>
				<FormField :label="__('Permissions')"><Select v-model="form.permissions" :options="permissionOptions" /></FormField>
			</form>
			<template #footer>
				<Button variant="outline" @click="panelOpen = false">{{ __('Cancel') }}</Button>
				<Button type="submit" form="fd-api-key-form" :loading="saving">{{ form.id ? __('Save changes') : __('Generate key') }}</Button>
			</template>
		</SidePanel>

		<Modal v-model:open="createdOpen" :title="__('Key created')" :description="__('Copy the secret now: it is not shown again.')">
			<div v-if="created" class="fd:flex fd:flex-col fd:gap-4">
				<FormField :label="__('Consumer key')"><CopyValue :value="created.consumer_key" /></FormField>
				<FormField :label="__('Consumer secret')"><CopyValue :value="created.consumer_secret" /></FormField>
			</div>
			<template #footer>
				<Button @click="created = null">{{ __('Done') }}</Button>
			</template>
		</Modal>
	</Card>
</template>
