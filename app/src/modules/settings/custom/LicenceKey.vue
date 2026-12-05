<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { __, sprintf } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Input from '@/ui/Input.vue';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { useLicence, useLicenceAction } from '../api';
import type { CustomRenderProps } from './types';

/**
 * The licence of Flexify Dashboard, kept by MDS (the MeuMouse distribution service): what it is and
 * until when, or a field to activate a key. A key the 2.0 licence client kept is offered in the field,
 * to be activated on MDS by the person, never behind their back.
 */
defineProps<CustomRenderProps>();

const licence = useLicence();
const action = useLicenceAction();
const key = ref('');

const state = computed(() => licence.data.value);

// Offer the key the previous licence server knew, once it is known.
watch(
	() => state.value?.previous_key,
	(previous) => {
		if (previous && !key.value) {
			key.value = previous;
		}
	},
	{ immediate: true },
);

const expires = computed(() => {
	const value = state.value?.expires_at;

	if (!value) {
		return '';
	}

	const date = new Date(value);

	return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(document.documentElement.lang || undefined, { dateStyle: 'long' }).format(date);
});

/** Why a key that is there does not count: expired, refused, or never checked. */
const problem = computed(() => {
	const value = state.value;

	if (!value || value.active || !value.license_key) {
		return '';
	}

	if (value.status === 'expired') {
		return __('This licence has expired. Renew it to keep receiving updates.');
	}

	return value.message || __('This licence key is not valid for this site.');
});

async function activate(): Promise<void> {
	try {
		await action.mutateAsync({ route: 'activate', licenseKey: key.value.trim() });
		key.value = '';
	} catch {
		// The mutation already said what went wrong; the key stays in the field to be corrected.
	}
}
</script>

<template>
	<Skeleton v-if="licence.isPending.value" height="2.75rem" />

	<Notice v-else-if="state && !state.available" tone="warning">{{ state.message }}</Notice>

	<Notice v-else-if="state?.status === 'not_required'" tone="info">{{ __('This site does not need a licence.') }}</Notice>

	<div v-else-if="state?.active" class="fd:flex fd:flex-col fd:items-start fd:gap-3">
		<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3">
			<Badge tone="success">{{ __('Active') }}</Badge>
			<!-- Only the last characters: the rest is a secret, and the server never sends it. -->
			<span v-if="state.license_key" class="fd:font-mono fd:text-theme-sm fd:text-ui-muted">{{ state.license_key }}</span>
			<span v-if="state.plan" class="fd:text-theme-xs fd:text-ui-muted">{{ state.plan }}</span>
			<span v-if="expires" class="fd:text-theme-xs fd:text-ui-muted">{{ sprintf(__('Until %s'), expires) }}</span>
		</div>
		<p v-if="!state.updates_allowed" class="fd:text-theme-xs fd:text-ui-muted">{{ __('This licence does not include updates.') }}</p>
		<div class="fd:flex fd:flex-wrap fd:gap-2">
			<Button variant="outline" size="sm" icon="refresh-cw" :loading="action.isLoading.value && action.variables.value?.route === 'validate'" @click="action.mutate({ route: 'validate' })">
				{{ __('Check now') }}
			</Button>
			<Button variant="outline" size="sm" :loading="action.isLoading.value && action.variables.value?.route === 'deactivate'" @click="action.mutate({ route: 'deactivate' })">
				{{ __('Deactivate') }}
			</Button>
		</div>
	</div>

	<div v-else class="fd:flex fd:flex-col fd:gap-3">
		<Notice v-if="problem" :tone="state?.status === 'expired' ? 'warning' : 'error'">
			{{ problem }}
			<Link v-if="state?.renew_url" :href="state.renew_url" target="_blank" class="fd:ms-1">{{ __('Renew the licence') }}</Link>
		</Notice>
		<p v-if="state?.previous_key && key === state.previous_key" class="fd:text-theme-xs fd:text-ui-muted">
			{{ __('This is the key from the previous licence server. Activate it to move it to the new one.') }}
		</p>
		<div class="fd:flex fd:flex-col fd:gap-2 fd:sm:flex-row fd:sm:items-center">
			<Input v-model="key" :placeholder="__('Your licence key')" :aria-label="__('Licence key')" autocomplete="off" :spellcheck="false" class="fd:w-full fd:sm:max-w-sm" />
			<Button size="sm" class="fd:self-start fd:sm:self-auto" :loading="action.isLoading.value" :disabled="!key.trim()" @click="activate">{{ __('Activate') }}</Button>
		</div>
	</div>
</template>
