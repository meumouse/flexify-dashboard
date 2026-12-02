<script setup lang="ts">
import { ref } from 'vue';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import SearchBox from '@/modules/users/SearchBox.vue';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import IconButton from '@/ui/IconButton.vue';
import Skeleton from '@/ui/Skeleton.vue';
import PluginIcon from './PluginIcon.vue';
import PluginStars from './PluginStars.vue';
import { usePluginActions, useRepositorySearch } from './api';
import { formatInstalls, isInstalled, type Plugin } from './plugins';

/**
 * The WordPress.org plugin directory, searched from here. A plugin already on the site says so, or
 * offers to be activated, instead of being installed twice.
 */

defineProps<{ installed: Plugin[] }>();

const search = ref('');
const results = useRepositorySearch(search);
const { installFromRepo, activate } = usePluginActions();
</script>

<template>
	<Card class="mb-5">
		<SearchBox v-model="search" :label="__('Search the plugin directory')" :delay="400" class="w-full sm:max-w-md" />
		<p class="mt-2 text-theme-xs text-ui-muted">{{ __('Results come from WordPress.org. Only what you type is sent there.') }}</p>
	</Card>

	<EmptyState v-if="search.trim().length < 2" icon="search" :title="__('Search for a plugin to add it to this site.')" />

	<div v-else-if="results.isPending.value && !results.error.value" class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" role="status">
		<span class="sr-only">{{ __('Loading') }}</span>
		<Skeleton v-for="index in 6" :key="index" height="10rem" rounded="card" />
	</div>

	<Card v-else-if="results.error.value">
		<p class="text-theme-sm text-ui-muted">{{ __('The plugin directory could not be reached.') }}</p>
	</Card>

	<EmptyState v-else-if="!results.data.value?.plugins.length" icon="search" :title="__('Nothing in the directory matches that.')" />

	<ul v-else class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
		<li v-for="plugin in results.data.value.plugins" :key="plugin.slug">
			<Card class="h-full">
				<div class="flex h-full flex-col">
					<div class="mb-3 flex items-start gap-3">
						<PluginIcon :src="plugin.icons?.['1x'] ?? plugin.icons?.default" />
						<div class="min-w-0 flex-1">
							<h3 class="truncate text-theme-sm font-semibold text-ui-text">{{ htmlToText(plugin.name) }}</h3>
							<p class="truncate text-theme-xs text-ui-muted">{{ htmlToText(plugin.author) }}</p>
						</div>
					</div>

					<p class="mb-3 line-clamp-3 flex-1 text-theme-xs text-ui-muted">{{ htmlToText(plugin.short_description) }}</p>

					<div class="mb-3 flex items-center justify-between gap-2">
						<PluginStars :rating="plugin.rating" />
						<span class="text-theme-xs text-ui-muted">{{ sprintf(__('%s installs'), formatInstalls(plugin.active_installs)) }}</span>
					</div>

					<div class="flex items-center gap-2">
						<template v-if="isInstalled(plugin.slug, installed)">
							<Badge v-if="isInstalled(plugin.slug, installed)?.active" tone="success">{{ __('Active') }}</Badge>
							<Button
								v-else
								variant="outline"
								size="sm"
								class="max-sm:h-11"
								:loading="activate.isLoading.value"
								@click="activate.mutate(isInstalled(plugin.slug, installed)!.slug)"
							>
								{{ __('Activate') }}
							</Button>
						</template>
						<Button
							v-else
							size="sm"
							icon="arrow-in-down-square-half"
							class="max-sm:h-11"
							:loading="installFromRepo.isLoading.value && installFromRepo.variables.value === plugin.slug"
							@click="installFromRepo.mutate(plugin.slug)"
						>
							{{ __('Install') }}
						</Button>
						<IconButton v-if="plugin.homepage" icon="arrow-up-right" :label="sprintf(__('More about %s'), htmlToText(plugin.name))" :href="plugin.homepage" target="_blank" class="ms-auto" />
					</div>
				</div>
			</Card>
		</li>
	</ul>
</template>
