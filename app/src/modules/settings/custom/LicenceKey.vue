<script setup lang="ts">
import { computed, ref } from 'vue';
import { __, sprintf } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Input from '@/ui/Input.vue';
import Notice from '@/ui/Notice.vue';
import { useLicence, useLicenceAction } from '../api';
import type { Settings } from '../schema';
import type { CustomRenderProps } from './types';

/** The licence key: the state of the licence in use, or a field to activate one. */
const props = defineProps<CustomRenderProps>();
const emit = defineEmits<{ change: [patch: Settings] }>();

const licence = useLicence();
const action = useLicenceAction();
const key = ref('');

const status = computed(() => licence.data.value);
const active = computed(() => status.value?.status === 'valid' || status.value?.status === 'active');
const stored = computed(() => String(props.settings.license_key || status.value?.license_key || ''));

async function activate(): Promise<void> {
	const value = key.value.trim();

	try {
		await action.mutateAsync({ route: 'activate', licenseKey: value });
		emit('change', { license_key: value });
		key.value = '';
	} catch {
		// The mutation already said what went wrong.
	}
}
</script>

<template>
	<Notice v-if="status?.is_dev" tone="info" :title="__('This looks like a development site, so no licence is needed here.')" />

	<div v-else-if="active" class="flex flex-col items-start gap-3">
		<div class="flex flex-wrap items-center gap-3">
			<Badge tone="success">{{ __('Active') }}</Badge>
			<!-- Only the last few characters, because the rest is a secret. -->
			<span v-if="stored" class="font-mono text-theme-sm text-ui-muted">••••••••{{ stored.slice(-4) }}</span>
			<span v-if="status?.type" class="text-theme-xs text-ui-muted">{{ status.type }}</span>
			<span v-if="status?.expires" class="text-theme-xs text-ui-muted">{{ sprintf(__('Until %s'), status.expires) }}</span>
		</div>
		<Button variant="outline" size="sm" :loading="action.isLoading.value" @click="action.mutate({ route: 'deactivate' })">{{ __('Deactivate') }}</Button>
	</div>

	<div v-else class="flex flex-col gap-2 sm:flex-row sm:items-center">
		<Input v-model="key" :placeholder="__('Your licence key')" :aria-label="__('Licence key')" autocomplete="off" class="w-full sm:max-w-sm" />
		<Button size="sm" class="self-start sm:self-auto" :loading="action.isLoading.value" :disabled="!key.trim()" @click="activate">{{ __('Activate') }}</Button>
	</div>
</template>
