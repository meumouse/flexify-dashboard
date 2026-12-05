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
	<div class="fd:flex fd:flex-col fd:gap-4">
		<ul v-if="sites.length" class="fd:flex fd:flex-col fd:gap-2">
			<li v-for="(site, index) in sites" :key="site.url" class="fd:flex fd:items-center fd:gap-3 fd:rounded-xl fd:border fd:border-ui-border fd:p-3">
				<Icon icon="globe" :size="20" class="fd:shrink-0 fd:text-ui-muted" />
				<div class="fd:min-w-0 fd:flex-1">
					<p class="fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ site.url }}</p>
					<p class="fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ site.username || __('No user set') }}</p>
				</div>
				<IconButton icon="x" :label="sprintf(__('Remove %s'), site.url)" size="sm" @click="removeAt(index)" />
			</li>
		</ul>
		<p v-else class="fd:text-theme-xs fd:text-ui-muted">{{ __('No other site is connected yet.') }}</p>

		<div class="fd:flex fd:flex-col fd:gap-3 fd:rounded-xl fd:border fd:border-dashed fd:border-ui-border fd:p-3">
			<FormField :label="__('Site address')">
				<Input v-model="siteUrl" type="url" placeholder="https://outro-site.com" autocomplete="off" />
			</FormField>

			<div class="fd:grid fd:gap-3 fd:sm:grid-cols-2">
				<FormField :label="__('Username there')">
					<Input v-model="siteUser" autocomplete="off" />
				</FormField>
				<FormField :label="__('Application password')" :hint="__('An application password, made on the other site. Not the password you sign in with.')">
					<PasswordInput v-model="sitePassword" autocomplete="new-password" />
				</FormField>
			</div>

			<Button size="sm" icon="plus" class="fd:self-start" @click="add">{{ __('Add the site') }}</Button>
		</div>
	</div>
</template>
