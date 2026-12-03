<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { canSubmit, connectorStep, humanizeType, isAiProvider, type Connector, type ConnectorsAnswer, type Credentials } from '@/shared/wp/connectors';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Link from '@/ui/Link.vue';
import PasswordInput from '@/ui/PasswordInput.vue';
import { useConnectorActions } from './api';
import ConnectorLogo from './ConnectorLogo.vue';

/**
 * One connector: what it is, where it stands, and the next step — its plugin first, then its
 * credentials. Each card has its own writes, so one being busy does not hold the others.
 */

const props = defineProps<{ connector: Connector; can: ConnectorsAnswer['can'] }>();

const { connect, disconnect, setUpPlugin } = useConnectorActions();
const confirm = useConfirm();

const step = computed(() => connectorStep(props.connector, props.can));
const typed = reactive<Credentials>({ key: '', username: '', password: '' });
/** Whether the credentials form is open. Closed until asked for: a page of empty key fields says little. */
const open = ref(false);

const TYPES: Record<string, () => string> = {
	spam_filtering: () => __('Spam filtering'),
};

/** The AI providers sit under a heading that already says what they are. */
const typeLabel = computed(() => (isAiProvider(props.connector) ? '' : (TYPES[props.connector.type]?.() ?? humanizeType(props.connector.type))));
const byPassword = computed(() => props.connector.method === 'application_password');
const refused = computed(() => (connect.error.value ? errorMessage(connect.error.value) : ''));
const plugin = computed(() => props.connector.plugin);
const pluginUrl = computed(() => `https://wordpress.org/plugins/${plugin.value?.slug ?? ''}/`);
const formId = computed(() => `fd-connector-${props.connector.id}-form`);

const externalText = computed(() =>
	props.connector.source === 'env'
		? __('The credentials come from an environment variable of the server, so they cannot be changed here.')
		: __('The credentials come from a constant in wp-config.php, so they cannot be changed here.'),
);

function clear(): void {
	typed.key = '';
	typed.username = '';
	typed.password = '';
	connect.reset();
}

function toggle(): void {
	open.value = !open.value;
	clear();
}

watch(step, (now, before) => {
	// With the plugin just set up, the credentials are the next thing to do.
	open.value = now === 'connect' && (before === 'install' || before === 'activate');
	clear();
});

function submit(): void {
	if (canSubmit(props.connector, typed) && !connect.isLoading.value) {
		connect.mutate({ connector: props.connector, typed: { ...typed } });
	}
}

async function askThenDisconnect(): Promise<void> {
	const confirmed = await confirm({
		title: sprintf(__('Disconnect %s?'), props.connector.name),
		message: __('The stored credentials are deleted. Whatever uses this connector stops working until it is connected again.'),
		confirmLabel: __('Disconnect'),
		danger: true,
	});

	if (confirmed) {
		disconnect.mutate(props.connector);
	}
}
</script>

<template>
	<li class="flex flex-col gap-4 p-4 md:p-5" :data-connector="connector.id" :data-step="step">
		<div class="flex flex-wrap items-center gap-x-4 gap-y-3">
			<ConnectorLogo :id="connector.id" :url="connector.logo_url" />

			<div class="min-w-0 flex-1 basis-56">
				<h3 class="flex flex-wrap items-center gap-2 text-theme-sm font-medium text-ui-text">
					{{ connector.name }}
					<Badge v-if="typeLabel">{{ typeLabel }}</Badge>
				</h3>
				<p v-if="connector.description" class="mt-0.5 text-theme-sm text-ui-muted">{{ connector.description }}</p>
			</div>

			<div class="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
				<template v-if="step === 'install' || step === 'activate'">
					<Button variant="outline" class="w-full sm:w-auto max-sm:min-h-11" :loading="setUpPlugin.isLoading.value" @click="setUpPlugin.mutate(connector)">
						{{ step === 'install' ? __('Install') : __('Activate') }}
						<span class="sr-only">{{ sprintf(__('the plugin for %s'), connector.name) }}</span>
					</Button>
				</template>

				<template v-else-if="step === 'unavailable'">
					<Badge tone="neutral">{{ __('Not available') }}</Badge>
				</template>

				<template v-else-if="step === 'ready'">
					<Badge tone="success" icon="check">{{ __('Active') }}</Badge>
				</template>

				<template v-else-if="step === 'external'">
					<Badge :tone="connector.connected ? 'success' : 'warning'" :icon="connector.connected ? 'check' : undefined">{{ connector.connected ? __('Connected') : __('Not connected') }}</Badge>
				</template>

				<template v-else-if="step === 'connected'">
					<Badge tone="success" icon="check">{{ __('Connected') }}</Badge>
					<Button variant="outline" class="max-sm:min-h-11 max-sm:flex-1" :loading="disconnect.isLoading.value" @click="askThenDisconnect">
						{{ __('Disconnect') }}
						<span class="sr-only">{{ connector.name }}</span>
					</Button>
				</template>

				<template v-else>
					<Button :variant="open ? 'outline' : 'primary'" class="w-full sm:w-auto max-sm:min-h-11" :aria-expanded="open" :aria-controls="formId" @click="toggle">
						{{ open ? __('Cancel') : __('Set up') }}
						<span class="sr-only">{{ connector.name }}</span>
					</Button>
				</template>
			</div>
		</div>

		<p v-if="step === 'unavailable' && plugin" class="text-theme-sm text-ui-muted">
			{{ plugin.installed ? __('Its plugin is installed but not active, and activating plugins is not yours to do.') : __('Its plugin is not installed, and installing plugins is not possible for you on this site.') }}
			<Link :href="pluginUrl" target="_blank">{{ __('About the plugin') }}</Link>
		</p>

		<p v-else-if="step === 'external'" class="text-theme-sm text-ui-muted">{{ externalText }}</p>

		<p v-else-if="step === 'connected' && connector.hint" class="text-theme-sm text-ui-muted">
			{{ byPassword ? __('Connected as') : __('Stored key:') }}
			<span class="font-mono text-ui-text" data-testid="connector-hint">{{ connector.hint }}</span>
		</p>

		<form v-else-if="step === 'connect' && open" :id="formId" class="flex flex-col gap-3 sm:flex-row sm:items-start" @submit.prevent="submit">
			<template v-if="byPassword">
				<FormField :label="__('User name')" class="w-full sm:flex-1">
					<Input v-model="typed.username" :name="`${connector.id}-username`" autocomplete="off" :spellcheck="false" autocapitalize="none" autofocus />
				</FormField>
				<FormField :label="__('Application password')" :error="refused" class="w-full sm:flex-1">
					<PasswordInput v-model="typed.password" :name="`${connector.id}-password`" autocomplete="off" />
				</FormField>
			</template>

			<FormField v-else :label="__('API key')" :hint="connector.source === 'database' ? __('The stored key is no longer accepted. A new one replaces it.') : ''" :error="refused" class="w-full sm:flex-1">
				<PasswordInput v-model="typed.key" :name="`${connector.id}-api-key`" autocomplete="off" />
			</FormField>

			<Button type="submit" class="w-full sm:mt-6.5 sm:w-auto max-sm:min-h-11" :loading="connect.isLoading.value" :disabled="!canSubmit(connector, typed)">{{ __('Connect') }}</Button>
		</form>

		<p v-if="step === 'connect' && open && connector.credentials_url" class="text-theme-sm text-ui-muted">
			{{ byPassword ? __('The application password is created on the other site.') : __('The key is created in your account with the service.') }}
			<Link :href="connector.credentials_url" target="_blank">{{ byPassword ? __('Create one') : __('Get a key') }}</Link>
		</p>
	</li>
</template>
