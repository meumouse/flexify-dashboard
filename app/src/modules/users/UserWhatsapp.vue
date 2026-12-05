<script setup lang="ts">
import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { computed, ref } from 'vue';
import { useApi } from '@/core/api';
import { ApiError } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Modal from '@/ui/Modal.vue';
import PhoneInput from '@/ui/PhoneInput.vue';
import type { User } from './api';

/**
 * The WhatsApp number a user signs in with (`users/{id}/whatsapp`), as a row of the Security card.
 * Draws nothing while the site does not offer signing in with WhatsApp.
 */

/** What `users/{id}/whatsapp` answers. */
interface WhatsappNumber {
	/** The site offers signing in with WhatsApp. */
	enabled: boolean;
	/** International number, or empty. */
	number: string;
	/** This account may sign in with a code (administrators may not, unless the site says so). */
	allowed: boolean;
	default_country: string;
}

const props = defineProps<{ user: User }>();

const { panel } = useApi();
const toasts = useToasts();
const cache = useQueryCache();

const open = ref(false);
const number = ref('');
const valid = ref<boolean | null>(null);
const error = ref('');

const key = () => ['user-whatsapp', props.user.id];

const state = useQuery({
	key,
	query: ({ signal }) => panel.request<WhatsappNumber>('GET', `users/${props.user.id}/whatsapp`, undefined, { signal }),
});

const save = useMutation({
	mutation: (value: string) => panel.request<WhatsappNumber>('POST', `users/${props.user.id}/whatsapp`, { number: value }),
	onSuccess: (saved) => {
		cache.setQueryData(key(), saved);
		toasts.success(saved.number ? __('WhatsApp number saved') : __('WhatsApp number removed'));
		open.value = false;
	},
	onError: (failure) => {
		// A refused number is said under the field; anything else is a toast.
		const field = failure instanceof ApiError ? failure.fields.phone : undefined;

		if (field) {
			error.value = field;
		} else {
			toasts.error(errorMessage(failure));
		}
	},
});

const summary = computed(() => {
	const data = state.data.value;

	if (!data?.number) {
		return __('No number yet. Add one to sign in with a code sent to WhatsApp.');
	}

	return data.allowed ? data.number : `${data.number} · ${__('This account signs in with its password.')}`;
});

function edit(): void {
	number.value = state.data.value?.number ?? '';
	error.value = '';
	open.value = true;
}

function submit(): void {
	if (number.value && valid.value === false) {
		error.value = __('Enter a valid WhatsApp number.');

		return;
	}

	error.value = '';
	save.mutate(number.value);
}
</script>

<template>
	<div v-if="state.data.value?.enabled" class="fd:flex fd:flex-wrap fd:items-center fd:justify-between fd:gap-x-4 fd:gap-y-3 fd:py-4" data-fd-component="user-whatsapp">
		<div class="fd:min-w-0 fd:flex-1 fd:basis-56">
			<p class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ __('WhatsApp') }}</p>
			<p class="fd:text-theme-xs fd:text-ui-muted" data-fd-whatsapp-number>{{ summary }}</p>
		</div>
		<Button variant="outline" size="sm" icon="whatsapp" class="fd:max-sm:h-11" @click="edit">{{ state.data.value.number ? __('Change number') : __('Add number') }}</Button>

		<Modal v-model:open="open" size="sm" :title="__('WhatsApp number')" :description="__('The number this user receives the sign in code on.')">
			<form id="fd-user-whatsapp" novalidate @submit.prevent="submit">
				<FormField :label="__('WhatsApp')" :hint="__('Leave it empty to remove the number.')" :error="error">
					<PhoneInput v-model="number" v-model:valid="valid" :default-country="state.data.value.default_country" />
				</FormField>
			</form>

			<template #footer>
				<Button variant="outline" @click="open = false">{{ __('Cancel') }}</Button>
				<Button type="submit" form="fd-user-whatsapp" :loading="save.isLoading.value">{{ __('Save number') }}</Button>
			</template>
		</Modal>
	</div>
</template>
