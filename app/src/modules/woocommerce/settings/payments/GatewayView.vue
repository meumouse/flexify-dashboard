<script setup lang="ts">
import { useQueryCache } from '@pinia/colada';
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import ActionBar from '@/ui/ActionBar.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Switch from '@/ui/Switch.vue';
import Textarea from '@/ui/Textarea.vue';
import { apiSettingsSchema, apiValuesToSave, initialValues, type SettingsValues } from '@/shared/woo/settings';
import { useWooApi } from '../../api';
import { useUnsavedChanges } from '../../shared/useUnsavedChanges';
import SettingsField from '@/modules/settings-schema/SettingsField.vue';
import { useStoreSettings } from '../store';
import BankAccounts from './BankAccounts.vue';
import { paymentKeys, useGateway } from './queries';

/**
 * A payment gateway: on or off, what the customer reads at checkout, and the gateway's own settings
 * drawn with the settings form. Gateways that keep part of their setup in a screen of their own
 * (onboarding, connected accounts) say so and link to it.
 */

const route = useRoute();
const cache = useQueryCache();
const toasts = useToasts();
const settings = useStoreSettings();
const { wc } = useWooApi();

const id = computed(() => String(route.params.id));
const gateway = useGateway(id);
/** Settings that have a place of their own on the page (the title is in `settings` too). */
const OWN_PLACE = ['title', 'enabled', 'description'];

const schema = computed(() => {
	if (!gateway.data.value) {
		return null;
	}

	const settings = Object.fromEntries(Object.entries(gateway.data.value.settings).filter(([key]) => !OWN_PLACE.includes(key)));

	return apiSettingsSchema(settings);
});
const classicUrl = computed(() => {
	const url = new URL(settings.boot.classic_url, window.location.href);

	url.searchParams.set('section', id.value);

	return url.toString();
});

const form = ref({ enabled: false, title: '', description: '' });
const values = ref<SettingsValues>({});
const start = ref('');
const saving = ref(false);

watch(
	() => gateway.data.value,
	(value) => {
		if (!value) {
			return;
		}

		form.value = { enabled: value.enabled, title: htmlToText(value.title), description: value.description };
		values.value = initialValues(schema.value);
		start.value = JSON.stringify([form.value, values.value]);
	},
	{ immediate: true },
);

const dirty = computed(() => start.value !== '' && JSON.stringify([form.value, values.value]) !== start.value);

useUnsavedChanges(() => dirty.value, __('The changes made to this payment method will be lost.'));

async function save(): Promise<void> {
	if (!schema.value) {
		return;
	}

	saving.value = true;

	try {
		await wc.request('PUT', `payment_gateways/${id.value}`, { ...form.value, settings: apiValuesToSave(schema.value, values.value) });
		start.value = JSON.stringify([form.value, values.value]);
		// Not the whole payments cache: the bank accounts below may be in the middle of an edit.
		refreshQueries(cache, paymentKeys.gateway(id.value), paymentKeys.providers);
		toasts.success(__('Payment method saved'));
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		saving.value = false;
	}
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6">
		<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3">
			<Button variant="ghost" size="sm" icon="arrow-left" to="/">{{ __('All payment methods') }}</Button>
			<h2 class="fd:min-w-0 fd:flex-1 fd:truncate fd:font-semibold fd:text-ui-text">{{ htmlToText(gateway.data.value?.method_title ?? '') || __('Payment method') }}</h2>
		</div>

		<Skeleton v-if="gateway.isPending.value" height="20rem" rounded="card" />
		<Notice v-else-if="gateway.error.value" tone="error">{{ errorMessage(gateway.error.value) }}</Notice>

		<template v-else-if="gateway.data.value && schema">
			<Notice v-if="gateway.data.value.needs_setup" tone="warning" :title="__('This payment method needs setup')">
				{{ __('Part of its setup happens on its own screen.') }}
				<Link :href="classicUrl">{{ __('Open the classic screen') }}</Link>
			</Notice>

			<form class="fd:flex fd:flex-col fd:gap-6" novalidate @submit.prevent="save">
				<Card :title="__('At checkout')" :description="htmlToText(gateway.data.value.method_description)">
					<div class="fd:flex fd:flex-col fd:gap-5">
						<FormField :label="__('Offer this payment method at checkout')" inline>
							<Switch v-model="form.enabled" />
						</FormField>
						<FormField :label="__('Title')" :hint="__('What the customer sees at checkout.')"><Input v-model="form.title" /></FormField>
						<FormField :label="__('Description')"><Textarea v-model="form.description" :rows="3" /></FormField>
					</div>
				</Card>

				<Card v-if="schema.groups[0].fields.length" :title="__('Settings')">
					<div class="fd:flex fd:flex-col fd:gap-5">
						<SettingsField v-for="field in schema.groups[0].fields" :key="field.id" v-model="values[field.id]" :field="field" :classic-url="classicUrl" />
					</div>
				</Card>

				<Card>
					<ActionBar>
						<Button type="submit" :loading="saving" :disabled="!dirty">{{ __('Save changes') }}</Button>
					</ActionBar>
				</Card>
			</form>

			<BankAccounts v-if="id === 'bacs'" />
		</template>
	</div>
</template>
