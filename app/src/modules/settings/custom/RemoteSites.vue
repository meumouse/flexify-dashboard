<script setup lang="ts">
import { computed, ref } from 'vue';
import { __, sprintf } from '@/core/i18n';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import PasswordInput from '@/ui/PasswordInput.vue';
import Icon from '@/ui/icons/Icon.vue';
import { normaliseSiteUrl, type Settings } from '../schema';
import type { CustomRenderProps } from './types';

/** The other sites this one can switch to, each reached with an application password. */
const props = defineProps<CustomRenderProps>();
const emit = defineEmits<{ change: [patch: Settings] }>();

interface RemoteSite {
	url: string;
	username?: string;
	app_password?: string;
}

const confirm = useConfirm();
const toasts = useToasts();
const sites = computed(() => (Array.isArray(props.settings.remote_sites) ? props.settings.remote_sites : []) as RemoteSite[]);
const siteUrl = ref('');
const siteUser = ref('');
const sitePassword = ref('');

function add(): void {
	const url = normaliseSiteUrl(siteUrl.value);

	if (!url) {
		toasts.error(__('That does not look like a site address.'));

		return;
	}

	if (sites.value.some((site) => site.url === url)) {
		toasts.error(__('That site is already on the list.'));

		return;
	}

	emit('change', { remote_sites: [...sites.value, { url, username: siteUser.value.trim(), app_password: sitePassword.value.trim() }] });
	siteUrl.value = '';
	siteUser.value = '';
	sitePassword.value = '';
}

async function removeAt(index: number): Promise<void> {
	const confirmed = await confirm({
		title: __('Remove this site?'),
		message: __('This site stops being reachable from here. Nothing on the other site changes.'),
		confirmLabel: __('Remove'),
		danger: true,
	});

	if (confirmed) {
		emit('change', { remote_sites: sites.value.filter((_site, position) => position !== index) });
	}
}
</script>

<template>
	<div class="flex flex-col gap-4">
		<ul v-if="sites.length" class="flex flex-col gap-2">
			<li v-for="(site, index) in sites" :key="site.url" class="flex items-center gap-3 rounded-xl border border-ui-border p-3">
				<Icon icon="globe" :size="20" class="shrink-0 text-ui-muted" />
				<div class="min-w-0 flex-1">
					<p class="truncate text-theme-sm font-medium text-ui-text">{{ site.url }}</p>
					<p class="truncate text-theme-xs text-ui-muted">{{ site.username || __('No user set') }}</p>
				</div>
				<IconButton icon="x" :label="sprintf(__('Remove %s'), site.url)" size="sm" @click="removeAt(index)" />
			</li>
		</ul>
		<p v-else class="text-theme-xs text-ui-muted">{{ __('No other site is connected yet.') }}</p>

		<div class="flex flex-col gap-3 rounded-xl border border-dashed border-ui-border p-3">
			<FormField :label="__('Site address')">
				<Input v-model="siteUrl" type="url" placeholder="https://outro-site.com" autocomplete="off" />
			</FormField>

			<div class="grid gap-3 sm:grid-cols-2">
				<FormField :label="__('Username there')">
					<Input v-model="siteUser" autocomplete="off" />
				</FormField>
				<FormField :label="__('Application password')" :hint="__('An application password, made on the other site. Not the password you sign in with.')">
					<PasswordInput v-model="sitePassword" autocomplete="new-password" />
				</FormField>
			</div>

			<Button size="sm" icon="plus" class="self-start" @click="add">{{ __('Add the site') }}</Button>
		</div>
	</div>
</template>
