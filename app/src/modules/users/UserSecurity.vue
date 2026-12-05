<script setup lang="ts">
import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { computed, ref } from 'vue';
import { useApi } from '@/core/api';
import { errorMessage } from '@/core/errors';
import { __, _n, sprintf } from '@/core/i18n';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { useSessionStore } from '@/stores/session';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Modal from '@/ui/Modal.vue';
import Skeleton from '@/ui/Skeleton.vue';
import UserWhatsapp from './UserWhatsapp.vue';
import { useUserMutations, type Sessions, type User } from './api';
import { formatDateTime, generatePassword } from './users';
import { refreshQueries } from '@/core/queries';

/**
 * The password and the open sessions of one user.
 *
 * Sessions come from `users/{id}/sessions`, a route of the plugin: core keeps them behind the
 * profile screen's admin-ajax and has nothing in REST for them.
 */

const props = defineProps<{ user: User }>();

const { panel } = useApi();
const session = useSessionStore();
const confirm = useConfirm();
const toasts = useToasts();
const cache = useQueryCache();
const { save } = useUserMutations();

const passwordOpen = ref(false);
const password = ref('');

const key = () => ['user-sessions', props.user.id];

const sessions = useQuery({
	key,
	query: ({ signal }) => panel.request<Sessions>('GET', `users/${props.user.id}/sessions`, undefined, { signal }),
});

const signOut = useMutation({
	mutation: () => panel.request<Sessions>('DELETE', `users/${props.user.id}/sessions`),
	onSuccess: () => {
		// Ending your own sessions ends this one as well; the next request would be refused.
		if (props.user.id === session.user.id) {
			window.location.href = session.urls.login;

			return;
		}

		toasts.success(__('Signed out of every device'));
		refreshQueries(cache, key());
	},
	onError: (error) => toasts.error(errorMessage(error)),
});

/** E-mail the link to choose a new password; the current one keeps working until they use it. */
const sendReset = useMutation({
	mutation: () => panel.request('POST', `users/${props.user.id}/password-reset`),
	onSuccess: () => toasts.success(sprintf(__('Reset link sent to %s'), props.user.email)),
	onError: (error) => toasts.error(errorMessage(error)),
});

const count = computed(() => sessions.data.value?.count ?? 0);

const sessionText = computed(() => {
	if (sessions.isPending.value) {
		return __('Loading');
	}

	if (!count.value) {
		return __('Not signed in anywhere');
	}

	const devices = sprintf(_n('%d device signed in', '%d devices signed in', count.value), count.value);
	const last = sessions.data.value?.last_login;

	return last ? `${devices} · ${sprintf(__('latest %s'), formatDateTime(last))}` : devices;
});

async function askThenSignOut(): Promise<void> {
	const confirmed = await confirm({
		title: __('Sign out of every device?'),
		message: props.user.id === session.user.id ? __('This includes this browser: you will be taken to the login screen.') : __('They will have to sign in again wherever they were.'),
		confirmLabel: __('Sign out everywhere'),
		danger: true,
	});

	if (confirmed) {
		signOut.mutate();
	}
}

function openPassword(): void {
	password.value = generatePassword();
	passwordOpen.value = true;
}

async function savePassword(): Promise<void> {
	const saved = await save
		.mutateAsync({ id: props.user.id, data: { password: password.value }, message: __('Password changed') })
		.then(() => true)
		.catch(() => false);

	if (saved) {
		passwordOpen.value = false;
	}
}
</script>

<template>
	<Card :title="__('Security')">
		<div class="fd:flex fd:flex-col fd:divide-y fd:divide-ui-border">
			<!-- Each row wraps instead of squeezing: on a phone the button goes under the text. -->
			<div class="fd:flex fd:flex-wrap fd:items-center fd:justify-between fd:gap-x-4 fd:gap-y-3 fd:pb-4">
				<div class="fd:min-w-0 fd:flex-1 fd:basis-56">
					<p class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ __('Password') }}</p>
					<p class="fd:text-theme-xs fd:text-ui-muted">{{ __('Set a new one. The current password stops working at once.') }}</p>
				</div>
				<Button variant="outline" size="sm" icon="key" class="fd:max-sm:h-11" @click="openPassword">{{ __('Change password') }}</Button>
			</div>
			<div class="fd:flex fd:flex-wrap fd:items-center fd:justify-between fd:gap-x-4 fd:gap-y-3 fd:py-4">
				<div class="fd:min-w-0 fd:flex-1 fd:basis-56">
					<p class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ __('Password reset link') }}</p>
					<p class="fd:text-theme-xs fd:text-ui-muted">{{ __('E-mail a link to choose a new password. The current one keeps working until it is used.') }}</p>
				</div>
				<Button variant="outline" size="sm" icon="envelope" class="fd:max-sm:h-11" :loading="sendReset.isLoading.value" @click="sendReset.mutate()">{{ __('Send reset link') }}</Button>
			</div>
			<UserWhatsapp :user="user" />
			<div class="fd:flex fd:flex-wrap fd:items-center fd:justify-between fd:gap-x-4 fd:gap-y-3 fd:pt-4">
				<div class="fd:min-w-0 fd:flex-1 fd:basis-56">
					<p class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ __('Active sessions') }}</p>
					<p class="fd:text-theme-xs fd:text-ui-muted" data-fd-sessions>{{ sessionText }}</p>
				</div>
				<Skeleton v-if="sessions.isPending.value" width="9rem" height="2rem" />
				<Button
					v-else
					variant="outline"
					size="sm"
					icon="arrow-out-right-square-half"
					class="fd:max-sm:h-11"
					:disabled="!count"
					:loading="signOut.isLoading.value"
					@click="askThenSignOut"
				>
					{{ __('Sign out everywhere') }}
				</Button>
			</div>
		</div>

		<Modal v-model:open="passwordOpen" size="sm" :title="__('Change password')" :description="__('Copy it now: it is not shown again after saving.')">
			<FormField :label="__('New password')" :error="password && password.length < 8 ? __('At least 8 characters.') : ''">
				<div class="fd:flex fd:items-center fd:gap-2">
					<Input v-model="password" autocomplete="new-password" :spellcheck="false" autocapitalize="none" class="fd:min-w-0 fd:flex-1" />
					<IconButton icon="refresh-cw" :label="__('Generate another')" variant="outline" @click="password = generatePassword()" />
				</div>
			</FormField>

			<template #footer>
				<Button variant="outline" @click="passwordOpen = false">{{ __('Cancel') }}</Button>
				<Button :loading="save.isLoading.value" :disabled="password.length < 8" @click="savePassword">{{ __('Save password') }}</Button>
			</template>
		</Modal>
	</Card>
</template>
