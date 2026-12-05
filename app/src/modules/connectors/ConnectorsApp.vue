<script setup lang="ts">
import { computed } from 'vue';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { isAiProvider, NO_CONNECTORS, pluginsToAskFor } from '@/shared/wp/connectors';
import PageShell from '@/shell/PageShell.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { useConnectorActions, useConnectors } from './api';
import ConnectorCard from './ConnectorCard.vue';

/**
 * Settings → Connectors: the AI providers and the other external services of the site, with the
 * credentials every plugin shares.
 */

const connectors = useConnectors();
const { setUpAiPlugin } = useConnectorActions();

const data = computed(() => connectors.data.value);
const answer = computed(() => data.value ?? NO_CONNECTORS);
const providers = computed(() => answer.value.connectors.filter(isAiProvider));
const others = computed(() => answer.value.connectors.filter((connector) => !isAiProvider(connector)));
const toAskFor = computed(() => pluginsToAskFor(answer.value));

/** The AI plugin is worth a word while it is missing, and while a site has providers to use it with. */
const aiPlugin = computed(() => {
	const plugin = answer.value.ai_plugin;

	if (!providers.value.length) {
		return null;
	}

	if (plugin.active) {
		return { text: __('The AI plugin is active: it uses the providers below for featured images, alternative text, titles, excerpts and more.'), action: '' as const };
	}

	const possible = plugin.installed ? answer.value.can.activate : answer.value.can.install;

	return {
		text: __('The AI plugin uses the providers below to generate featured images, alternative text, titles, excerpts and more.'),
		action: possible ? (plugin.installed ? ('activate' as const) : ('install' as const)) : ('' as const),
	};
});
</script>

<template>
	<PageShell>
		<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
			<PageHeader :title="__('Connectors')" :description="__('API keys and credentials of external services, stored once and shared by every plugin.')" />

			<Notice v-if="connectors.error.value && !data" tone="error">{{ errorMessage(connectors.error.value) }}</Notice>

			<div v-else-if="!data" class="fd:flex fd:flex-col fd:gap-4">
				<Skeleton height="5rem" rounded="card" />
				<Skeleton height="14rem" rounded="card" />
			</div>

			<template v-else>
				<Notice v-if="toAskFor.length" tone="info" data-testid="connectors-ask">
					{{
						data.file_mods
							? __('Installing plugins is not yours to do on this site. Ask an administrator for the ones a connector needs:')
							: __('This site does not let plugins be installed from here. The ones a connector needs go in with the site’s own deployment:')
					}}
					<span class="fd:font-mono">{{ toAskFor.join(', ') }}</span>
				</Notice>

				<Card v-if="!data.connectors.length">
					<EmptyState icon="link" :title="__('No connectors yet')" :description="__('They appear here when a plugin that uses an external service is installed. Each one registers the credentials it needs, and all of them are managed in one place.')">
						<Button v-if="data.directory_url" variant="outline" :href="data.directory_url">{{ __('Search the plugin directory') }}</Button>
					</EmptyState>
				</Card>

				<Card v-if="providers.length" flush :title="__('AI providers')" :description="__('The services that generate text and images for the site.')" data-testid="connectors-ai">
					<div v-if="aiPlugin" class="fd:flex fd:flex-wrap fd:items-center fd:justify-between fd:gap-x-4 fd:gap-y-3 fd:border-y fd:border-ui-border fd:p-4 fd:md:px-5" data-testid="connectors-ai-plugin">
						<p class="fd:min-w-0 fd:flex-1 fd:basis-64 fd:text-theme-sm fd:text-ui-text">
							{{ aiPlugin.text }}
							<Link href="https://wordpress.org/plugins/ai/" target="_blank">{{ __('About the AI plugin') }}</Link>
						</p>
						<Button v-if="aiPlugin?.action" class="fd:w-full fd:sm:w-auto fd:max-sm:min-h-11" icon="sparkles" :loading="setUpAiPlugin.isLoading.value" @click="setUpAiPlugin.mutate(data.ai_plugin.installed)">
							{{ data.ai_plugin.installed ? __('Activate the AI plugin') : __('Install the AI plugin') }}
						</Button>
						<Button v-else-if="data.ai_plugin.url" variant="outline" class="fd:w-full fd:sm:w-auto fd:max-sm:min-h-11" :href="data.ai_plugin.url">{{ __('AI plugin features') }}</Button>
					</div>

					<ul class="fd:flex fd:flex-col fd:divide-y fd:divide-ui-border">
						<ConnectorCard v-for="connector in providers" :key="connector.id" :connector="connector" :can="data.can" />
					</ul>
				</Card>

				<Card v-if="others.length" flush :title="providers.length ? __('Other services') : __('Services')" data-testid="connectors-other">
					<ul class="fd:flex fd:flex-col fd:divide-y fd:divide-ui-border fd:border-t fd:border-ui-border">
						<ConnectorCard v-for="connector in others" :key="connector.id" :connector="connector" :can="data.can" />
					</ul>
				</Card>

				<p v-if="data.connectors.length && data.directory_url && data.can.install" class="fd:text-theme-sm fd:text-ui-muted">
					{{ __('Is the connector you need not listed?') }}
					<Link :href="data.directory_url">{{ __('Search the plugin directory') }}</Link>
				</p>
			</template>
		</div>
	</PageShell>
</template>
