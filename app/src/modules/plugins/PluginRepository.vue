<script setup lang="ts">
import { computed, ref } from 'vue';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import SearchBox from '@/ui/SearchBox.vue';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Icon from '@/ui/icons/Icon.vue';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import Skeleton from '@/ui/Skeleton.vue';
import PluginIcon from './PluginIcon.vue';
import PluginStars from './PluginStars.vue';
import { usePluginActions, useRepositorySearch } from './api';
import { errorMessage } from '@/core/errors';
import { formatInstalls, isInstalled, siteHost, type Plugin } from './plugins';

/**
 * The WordPress.org plugin directory. It opens on the featured plugins, as the core "Add Plugins"
 * screen does, and a search of two letters or more replaces them. A plugin already on the site says
 * so, or offers to be activated, instead of being installed twice.
 */

defineProps<{ installed: Plugin[] }>();

const search = ref('');
const results = useRepositorySearch(search);
const searching = computed(() => search.value.trim().length > 1);
const { installFromRepo, activate } = usePluginActions();
</script>

<template>
	<div class="mb-5 flex flex-col gap-2">
		<SearchBox v-model="search" :label="__('Search the plugin directory')" :delay="400" class="w-full sm:max-w-md" />
		<p class="text-theme-xs text-ui-muted">{{ __('Results come from WordPress.org. Only what you type is sent there.') }}</p>
	</div>

	<h2 class="mb-4 text-theme-base font-semibold text-ui-text">{{ searching ? __('Search results') : __('Featured plugins') }}</h2>

	<div v-if="results.isPending.value && !results.error.value" class="grid gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3" role="status">
		<span class="sr-only">{{ __('Loading') }}</span>
		<Skeleton v-for="index in 6" :key="index" height="13rem" rounded="card" />
	</div>

	<Notice v-else-if="results.error.value" tone="error">{{ errorMessage(results.error.value) }}</Notice>

	<EmptyState v-else-if="!results.data.value?.plugins.length" icon="search" :title="__('Nothing in the directory matches that.')" />

	<ul v-else class="defer-offscreen grid gap-4 [--fd-defer-size:15rem] @2xl:grid-cols-2 @5xl:grid-cols-3">
		<li v-for="plugin in results.data.value.plugins" :key="plugin.slug" class="flex min-w-0 flex-col rounded-2xl border border-ui-border bg-ui-surface" :data-fd-repo-plugin="plugin.slug">
			<div class="flex flex-1 flex-col gap-3 p-5">
				<div class="flex items-start justify-between gap-3">
					<PluginIcon :src="plugin.icons?.['1x'] ?? plugin.icons?.default" />
					<Link v-if="plugin.homepage" :href="plugin.homepage" target="_blank" muted class="inline-flex min-w-0 items-center gap-1 text-theme-xs">
						<span class="truncate">{{ siteHost(plugin.homepage) }}</span>
						<Icon icon="arrow-up-right" :size="14" />
					</Link>
				</div>

				<div class="min-w-0">
					<h3 class="text-theme-sm font-semibold text-ui-text">{{ htmlToText(plugin.name) }}</h3>
					<p class="truncate text-theme-xs text-ui-muted">{{ htmlToText(plugin.author) }}</p>
				</div>

				<p class="line-clamp-3 flex-1 text-theme-sm text-ui-muted">{{ htmlToText(plugin.short_description) }}</p>

				<div class="flex items-center justify-between gap-2">
					<PluginStars :rating="plugin.rating" />
					<span class="text-theme-xs text-ui-muted">{{ sprintf(__('%s installs'), formatInstalls(plugin.active_installs)) }}</span>
				</div>
			</div>

			<div class="flex min-h-14 items-center justify-between gap-3 border-t border-ui-border px-5 py-3">
				<template v-if="isInstalled(plugin.slug, installed)">
					<span class="text-theme-xs text-ui-muted">{{ __('Installed') }}</span>
					<Badge v-if="isInstalled(plugin.slug, installed)?.active" tone="success">{{ __('Active') }}</Badge>
					<Button
						v-else
						variant="outline"
						size="sm"
						class="max-sm:h-11"
						:loading="activate.isLoading.value"
						:aria-label="sprintf(__('Activate %s'), htmlToText(plugin.name))"
						@click="activate.mutate(isInstalled(plugin.slug, installed)!.slug)"
					>
						{{ __('Activate') }}
					</Button>
				</template>
				<template v-else>
					<span class="text-theme-xs text-ui-muted">{{ sprintf(__('Version %s'), plugin.version) }}</span>
					<Button
						size="sm"
						icon="arrow-in-down-square-half"
						class="max-sm:h-11"
						:loading="installFromRepo.isLoading.value && installFromRepo.variables.value === plugin.slug"
						:aria-label="sprintf(__('Install %s'), htmlToText(plugin.name))"
						@click="installFromRepo.mutate(plugin.slug)"
					>
						{{ __('Install') }}
					</Button>
				</template>
			</div>
		</li>
	</ul>
</template>
