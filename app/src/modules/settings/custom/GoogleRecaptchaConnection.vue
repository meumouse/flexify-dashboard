<script setup lang="ts">
import { computed, ref } from 'vue';
import { __ } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import PasswordInput from '@/ui/PasswordInput.vue';
import { useSaveRecaptcha } from '../api';
import type { Settings } from '../schema';
import type { CustomRenderProps } from './types';

/**
 * The reCAPTCHA keys of the login screen. They are saved by a route of their own: the secret is kept
 * by the server, encrypted, and only the site key comes back onto the screen.
 */
const props = defineProps<CustomRenderProps>();
const emit = defineEmits<{ change: [patch: Settings] }>();

const save = useSaveRecaptcha();
const siteKey = ref(String(props.settings.google_recaptcha_site_key ?? ''));
const secret = ref('');
const configured = computed(() => Boolean(props.settings.google_recaptcha_site_key));

async function submit(): Promise<void> {
	const keys = { site_key: siteKey.value.trim(), secret_key: secret.value.trim() };

	try {
		await save.mutateAsync(keys);
		emit('change', { google_recaptcha_site_key: keys.site_key });
		secret.value = '';
	} catch {
		// The mutation already said what went wrong.
	}
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:items-start fd:gap-3">
		<Badge v-if="configured" tone="success">{{ __('Keys are set') }}</Badge>

		<FormField :label="__('Site key')" class="fd:w-full fd:sm:max-w-md">
			<Input v-model="siteKey" autocomplete="off" />
		</FormField>

		<FormField :label="__('Secret key')" :hint="configured ? __('Leave empty to keep the one already stored.') : ''" class="fd:w-full fd:sm:max-w-md">
			<PasswordInput v-model="secret" autocomplete="new-password" />
		</FormField>

		<Button size="sm" :loading="save.isLoading.value" :disabled="!siteKey.trim()" @click="submit">{{ __('Save the keys') }}</Button>
	</div>
</template>
