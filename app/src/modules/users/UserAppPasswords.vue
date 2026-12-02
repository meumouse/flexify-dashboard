<script setup lang="ts">
import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { ref } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { useApi } from '@/core/api';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import CopyValue from '@/ui/CopyValue.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Notice from '@/ui/Notice.vue';
import Skeleton from '@/ui/Skeleton.vue';
import type { User } from './api';
import { formatDateTime } from './users';

/**
 * The application passwords of a user: passwords for apps and scripts to reach the site as them,
 * each one named, revocable on its own, and shown once — when it is created.
 */

/** An application password as `wp/v2` lists it; `password` only comes with the creation. */
interface AppPassword {
	uuid: string;
	name: string;
	created: string;
	last_used: string | null;
	last_ip: string | null;
	password?: string;
}

const props = defineProps<{ user: User }>();

const { wp } = useApi();
const toasts = useToasts();
const confirm = useConfirm();
const cache = useQueryCache();

const base = () => `users/${props.user.id}/application-passwords`;
const key = () => ['user-app-passwords', props.user.id];

const passwords = useQuery({
	key,
	query: ({ signal }) => wp.request<AppPassword[]>('GET', base(), undefined, { signal }),
});

const name = ref('');
/** The password just created, kept only until the card is left. */
const created = ref<AppPassword | null>(null);

const create = useMutation({
	mutation: () => wp.request<AppPassword>('POST', base(), { name: name.value.trim() }),
	onSuccess: (password) => {
		created.value = password;
		name.value = '';
		refreshQueries(cache, key());
	},
	onError: (error) => toasts.error(errorMessage(error)),
});

const revoke = useMutation({
	mutation: (uuid: string) => wp.request('DELETE', uuid ? `${base()}/${uuid}` : base()),
	onSuccess: (_result, uuid) => {
		toasts.success(uuid ? __('Application password revoked') : __('All application passwords revoked'));
		created.value = null;
		refreshQueries(cache, key());
	},
	onError: (error) => toasts.error(errorMessage(error)),
});

async function askThenRevoke(password: AppPassword | null): Promise<void> {
	const confirmed = await confirm({
		title: password ? sprintf(__('Revoke “%s”?'), password.name) : __('Revoke every application password?'),
		message: __('Whatever signs in with it stops working at once.'),
		confirmLabel: __('Revoke'),
		danger: true,
	});

	if (confirmed) {
		revoke.mutate(password?.uuid ?? '');
	}
}
</script>

<template>
	<Card :title="__('Application passwords')" :description="__('For apps and scripts that reach the site as this user. They cannot be used to sign in to this panel.')" data-testid="app-passwords">
		<div class="flex flex-col gap-4">
			<Notice v-if="created?.password" tone="success" :title="sprintf(__('Password for “%s”'), created.name)" data-testid="app-password-created">
				<p class="mb-2">{{ __('Copy it now: it is not shown again.') }}</p>
				<CopyValue :value="created.password" :label="__('Application password')" />
			</Notice>

			<form class="flex flex-col gap-3 sm:flex-row sm:items-end" @submit.prevent="name.trim() && create.mutate()">
				<FormField :label="__('New application password')" :hint="__('A name to tell it apart: the app or the script that will use it.')" class="w-full sm:flex-1">
					<Input v-model="name" autocomplete="off" />
				</FormField>
				<Button type="submit" variant="outline" icon="plus" class="w-full sm:w-auto max-sm:min-h-11" :loading="create.isLoading.value" :disabled="!name.trim()">{{ __('Create') }}</Button>
			</form>

			<Notice v-if="passwords.error.value" tone="error">{{ errorMessage(passwords.error.value) }}</Notice>
			<Skeleton v-else-if="passwords.isPending.value" :lines="2" />
			<p v-else-if="!passwords.data.value?.length" class="text-theme-sm text-ui-muted">{{ __('None yet.') }}</p>
			<ul v-else class="flex flex-col divide-y divide-ui-border">
				<li v-for="password in passwords.data.value" :key="password.uuid" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
					<div class="min-w-0 flex-1 basis-56">
						<p class="truncate text-theme-sm font-medium text-ui-text">{{ password.name }}</p>
						<p class="text-theme-xs text-ui-muted">
							{{ sprintf(__('Created %s'), formatDateTime(password.created)) }} ·
							{{ password.last_used ? sprintf(__('last used %s'), formatDateTime(password.last_used)) : __('never used') }}
						</p>
					</div>
					<IconButton icon="trash" :label="sprintf(__('Revoke “%s”'), password.name)" variant="outline" class="max-sm:size-11" @click="askThenRevoke(password)" />
				</li>
			</ul>
		</div>

		<template v-if="(passwords.data.value?.length ?? 0) > 1" #footer>
			<Button variant="outline" size="sm" class="text-ui-danger max-sm:min-h-11" :loading="revoke.isLoading.value" @click="askThenRevoke(null)">{{ __('Revoke all') }}</Button>
		</template>
	</Card>
</template>
