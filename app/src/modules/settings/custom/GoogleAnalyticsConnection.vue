<script setup lang="ts">
import { computed, ref } from 'vue';
import { __ } from '@/core/i18n';
import { useConfirm } from '@/composables/useConfirm';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Notice from '@/ui/Notice.vue';
import Select from '@/ui/Select.vue';
import Textarea from '@/ui/Textarea.vue';
import { useAnalyticsActions, useAnalyticsProperties, useAnalyticsStatus } from '../api';

/**
 * Google Analytics through a service account: paste its key to connect, then choose the property to
 * read. The key is stored encrypted by its own route, never with the other settings.
 */
const confirm = useConfirm();
const status = useAnalyticsStatus();
const connected = computed(() => Boolean(status.data.value?.connected));
const properties = useAnalyticsProperties(() => connected.value);
const { connect, chooseProperty, disconnect } = useAnalyticsActions();
const credentials = ref('');

const options = computed(() => [
	{ value: '', label: __('Choose a property') },
	...(properties.data.value ?? []).map((property) => ({
		value: String(property.property_id ?? property.id ?? ''),
		label: property.displayName ?? property.name ?? String(property.id ?? ''),
	})),
]);

async function submit(): Promise<void> {
	try {
		await connect.mutateAsync(credentials.value.trim());
		credentials.value = '';
	} catch {
		// The mutation already said what went wrong.
	}
}

async function askThenDisconnect(): Promise<void> {
	const confirmed = await confirm({
		title: __('Disconnect Google Analytics?'),
		message: __('The stored credentials are removed from this site. The data stays with Google.'),
		confirmLabel: __('Disconnect'),
		danger: true,
	});

	if (confirmed) {
		disconnect.mutate();
	}
}
</script>

<template>
	<div v-if="connected" class="fd:flex fd:flex-col fd:items-start fd:gap-3">
		<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3">
			<Badge tone="success">{{ __('Connected') }}</Badge>
			<span v-if="status.data.value?.account" class="fd:text-theme-xs fd:text-ui-muted">{{ status.data.value.account }}</span>
		</div>

		<Select
			:model-value="status.data.value?.property_id ?? ''"
			:options="options"
			:aria-label="__('Analytics property')"
			class="fd:w-full fd:sm:max-w-sm"
			@change="(value: string) => value && chooseProperty.mutate(value)"
		/>

		<Button variant="outline" size="sm" :loading="disconnect.isLoading.value" @click="askThenDisconnect">{{ __('Disconnect') }}</Button>
	</div>

	<div v-else class="fd:flex fd:flex-col fd:items-start fd:gap-3">
		<Notice tone="info" :title="__('A service account is needed.')" class="fd:w-full">
			{{ __('Create one in Google Cloud, give it read access to the property, and paste its JSON key here. It is stored encrypted.') }}
		</Notice>

		<FormField :label="__('Service account key')" class="fd:w-full">
			<Textarea v-model="credentials" :rows="5" monospace placeholder='{"type": "service_account", ...}' spellcheck="false" />
		</FormField>

		<Button size="sm" :loading="connect.isLoading.value" :disabled="!credentials.trim()" @click="submit">{{ __('Connect') }}</Button>
	</div>
</template>
