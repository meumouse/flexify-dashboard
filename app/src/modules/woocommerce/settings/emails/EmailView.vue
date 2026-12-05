<script setup lang="ts">
import { useQuery, useQueryCache } from '@pinia/colada';
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import { useNamespace } from '@/core/api';
import { refreshQueries } from '@/core/queries';
import { useSessionStore } from '@/stores/session';
import ActionBar from '@/ui/ActionBar.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { apiSettingsSchema, apiValuesToSave, initialValues, type ApiSetting, type SettingsValues } from '@/shared/woo/settings';
import { useWooApi } from '../../api';
import { useUnsavedChanges } from '../../shared/useUnsavedChanges';
import SettingsField from '@/modules/settings-schema/SettingsField.vue';
import { useStoreSettings } from '../store';
import { previewUrl, useEmailsBoot } from './emails';

/**
 * One e-mail: on or off, recipients, subject, heading and the extra text (WooCommerce's settings of
 * the e-mail, `wc/v3/settings/email_{id}`), its preview with sample data, and a test sent to any
 * address.
 */

const route = useRoute();
const cache = useQueryCache();
const toasts = useToasts();
const session = useSessionStore();
const settings = useStoreSettings();
const boot = useEmailsBoot();
const { wc } = useWooApi();
// WooCommerce's own preview routes, the ones its e-mail settings screen calls.
const previewApi = useNamespace('wc-admin-email');

const id = computed(() => String(route.params.id));
const email = computed(() => boot.value.emails.find((item) => item.id === id.value));
const key = computed(() => ['woo', 'email-settings', id.value]);

const fields = useQuery<ApiSetting[]>({ key: () => key.value, query: () => wc.request('GET', `settings/email_${id.value}`) });
const schema = computed(() => (fields.data.value ? apiSettingsSchema(Object.fromEntries(fields.data.value.map((field) => [field.id, field]))) : null));

const values = ref<SettingsValues>({});
const start = ref('');
const saving = ref(false);

watch(
	schema,
	(value) => {
		values.value = initialValues(value);
		start.value = JSON.stringify(values.value);
	},
	{ immediate: true },
);

const dirty = computed(() => start.value !== '' && JSON.stringify(values.value) !== start.value);

useUnsavedChanges(() => dirty.value, __('The changes made to this e-mail will be lost.'));

async function save(): Promise<void> {
	if (!schema.value) {
		return;
	}

	saving.value = true;

	try {
		const update = Object.entries(apiValuesToSave(schema.value, values.value)).map(([field, value]) => ({ id: field, value }));

		await wc.request('POST', `settings/email_${id.value}/batch`, { update });
		start.value = JSON.stringify(values.value);
		refreshQueries(cache, key.value);
		toasts.success(__('E-mail saved'));
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		saving.value = false;
	}
}

/* Preview and test --------------------------------------------------------------------------------- */

const frame = computed(() => (email.value && boot.value.preview_url ? previewUrl(boot.value.preview_url, email.value.class) : ''));
const testTo = ref(session.user.email ?? '');
const sending = ref(false);

async function sendTest(): Promise<void> {
	if (!email.value) {
		return;
	}

	sending.value = true;

	try {
		await previewApi.request('POST', 'settings/email/send-preview', { type: email.value.class, email: testTo.value, nonce: boot.value.preview_nonce });
		toasts.success(__('Test e-mail sent'));
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		sending.value = false;
	}
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6">
		<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3">
			<Button variant="ghost" size="sm" icon="arrow-left" to="/">{{ __('All e-mails') }}</Button>
			<h2 class="fd:min-w-0 fd:flex-1 fd:truncate fd:font-semibold fd:text-ui-text">{{ htmlToText(email?.title ?? '') || __('E-mail') }}</h2>
		</div>

		<Notice v-if="email" tone="info">{{ htmlToText(email.description) }}</Notice>
		<Notice v-if="boot.block_editor" tone="info">
			{{ __('The content of this e-mail is edited in the block editor.') }}
			<Link :href="settings.boot.classic_url">{{ __('Open the classic screen') }}</Link>
		</Notice>

		<Skeleton v-if="fields.isPending.value" height="20rem" rounded="card" />
		<Notice v-else-if="fields.error.value" tone="error">{{ errorMessage(fields.error.value) }}</Notice>
		<form v-else-if="schema" class="fd:flex fd:flex-col fd:gap-6" novalidate @submit.prevent="save">
			<Card :title="__('Settings')">
				<div class="fd:flex fd:flex-col fd:gap-5">
					<SettingsField v-for="field in schema.groups[0].fields" :key="field.id" v-model="values[field.id]" :field="field" :classic-url="settings.boot.classic_url" />
				</div>
			</Card>
			<Card>
				<ActionBar>
					<Button type="submit" :loading="saving" :disabled="!dirty">{{ __('Save changes') }}</Button>
				</ActionBar>
			</Card>
		</form>

		<Card v-if="frame" :title="__('Preview')" :description="__('With sample order data. Save first to see your changes.')">
			<iframe :src="frame" :title="__('E-mail preview')" class="fd:h-[36rem] fd:w-full fd:rounded-xl fd:border fd:border-ui-border fd:bg-white" loading="lazy" />
			<form class="fd:mt-4 fd:flex fd:flex-col fd:gap-2 fd:sm:flex-row fd:sm:items-end" novalidate @submit.prevent="sendTest">
				<FormField :label="__('Send a test to')" class="fd:w-full fd:sm:flex-1"><Input v-model="testTo" type="email" /></FormField>
				<Button type="submit" variant="outline" icon="envelope" :loading="sending" :disabled="!testTo">{{ __('Send test') }}</Button>
			</form>
		</Card>
	</div>
</template>
