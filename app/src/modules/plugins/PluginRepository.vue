<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import SearchBox from '@/ui/SearchBox.vue';
import Button from '@/ui/Button.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Icon from '@/ui/icons/Icon.vue';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import Pagination from '@/ui/Pagination.vue';
import Skeleton from '@/ui/Skeleton.vue';
import PluginDetails from './PluginDetails.vue';
import PluginIcon from './PluginIcon.vue';
import PluginStars from './PluginStars.vue';
import RepoPluginAction from './RepoPluginAction.vue';
import { useRepositorySearch } from './api';
import { errorMessage } from '@/core/errors';
import { formatInstalls, isInstalled, repoIcon, siteHost, type Plugin, type RepoPlugin } from './plugins';

/**
 * The WordPress.org plugin directory. It opens on the featured plugins, as the core "Add Plugins"
 * screen does, and a search of two letters or more replaces them. A plugin already on the site says
 * so, or offers to be activated, instead of being installed twice. Its name and "View details" open
 * the plugin's directory card, which core shows before "Install Now" too.
 */

defineProps<{ installed: Plugin[] }>();

/** What was searched; the list keeps it in the address, so a search can be reloaded and shared. */
const search = defineModel<string>('search', { default: '' });
/** Which page of the results is shown; in the address too, so the back gesture returns to it. */
const page = defineModel<number>('page', { default: 1 });
const results = useRepositorySearch(search, page);
/** Kept while the next page loads, so the pagination stays where the pointer is. */
const totalPages = ref(1);

watch(
	() => results.data.value?.info?.pages,
	(pages) => {
		if (pages !== undefined) {
			totalPages.value = Math.max(1, pages);
		}
	},
	{ immediate: true },
);
const searching = computed(() => search.value.trim().length > 1);
/** The plugin whose card is open, kept whole so the panel can still install it — and kept after
 * closing, so its footer does not empty while the panel slides out. */
const details = ref<RepoPlugin | null>(null);
const detailsOpen = ref(false);

function showDetails(plugin: RepoPlugin): void {
	details.value = plugin;
	detailsOpen.value = true;
}
</script>

<template>
	<div class="fd:mb-5 fd:flex fd:flex-col fd:gap-2">
		<SearchBox v-model="search" :label="__('Search the plugin directory')" :delay="400" class="fd:w-full fd:sm:max-w-md" />
		<p class="fd:text-theme-xs fd:text-ui-muted">{{ __('Results come from WordPress.org. Only what you type is sent there.') }}</p>
	</div>

	<h2 class="fd:mb-4 fd:font-semibold fd:text-ui-text">{{ searching ? __('Search results') : __('Featured plugins') }}</h2>

	<div v-if="results.isPending.value && !results.error.value" class="fd:grid fd:gap-4 fd:@2xl:grid-cols-2 fd:@5xl:grid-cols-3" role="status">
		<span class="fd:sr-only">{{ __('Loading') }}</span>
		<Skeleton v-for="index in 6" :key="index" height="13rem" rounded="card" />
	</div>

	<Notice v-else-if="results.error.value" tone="error">{{ errorMessage(results.error.value) }}</Notice>

	<EmptyState v-else-if="!results.data.value?.plugins.length" icon="search" :title="__('Nothing in the directory matches that.')" />

	<ul v-else class="fd:defer-offscreen fd:grid fd:gap-4 fd:[--fd-defer-size:15rem] fd:@2xl:grid-cols-2 fd:@5xl:grid-cols-3">
		<li v-for="plugin in results.data.value.plugins" :key="plugin.slug" class="fd:flex fd:min-w-0 fd:flex-col fd:rounded-2xl fd:border fd:border-ui-border fd:bg-ui-surface" :data-fd-repo-plugin="plugin.slug">
			<div class="fd:flex fd:flex-1 fd:flex-col fd:gap-3 fd:p-5">
				<div class="fd:flex fd:items-start fd:justify-between fd:gap-3">
					<PluginIcon :src="repoIcon(plugin)" />
					<Link v-if="plugin.homepage" :href="plugin.homepage" target="_blank" muted class="fd:inline-flex fd:min-w-0 fd:items-center fd:gap-1 fd:text-theme-xs">
						<span class="fd:truncate">{{ siteHost(plugin.homepage) }}</span>
						<Icon icon="arrow-up-right" :size="14" />
					</Link>
				</div>

				<div class="fd:min-w-0">
					<h3 class="fd:text-theme-sm fd:font-semibold fd:text-ui-text">
						<button type="button" class="fd:text-start fd:hover:text-ui-primary fd:hover:underline fd:focus-visible:underline" @click="showDetails(plugin)">{{ htmlToText(plugin.name) }}</button>
					</h3>
					<p class="fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ htmlToText(plugin.author) }}</p>
				</div>

				<p class="fd:line-clamp-3 fd:flex-1 fd:text-theme-sm fd:text-ui-muted">{{ htmlToText(plugin.short_description) }}</p>

				<div class="fd:flex fd:items-center fd:justify-between fd:gap-2">
					<PluginStars :rating="plugin.rating" />
					<span class="fd:text-theme-xs fd:text-ui-muted">{{ sprintf(__('%s installs'), formatInstalls(plugin.active_installs)) }}</span>
				</div>
			</div>

			<div class="fd:flex fd:min-h-14 fd:items-center fd:justify-between fd:gap-3 fd:border-t fd:border-ui-border fd:px-5 fd:py-3">
				<span class="fd:text-theme-xs fd:text-ui-muted">{{ isInstalled(plugin.slug, installed) ? __('Installed') : sprintf(__('Version %s'), plugin.version) }}</span>
				<div class="fd:flex fd:items-center fd:gap-2">
					<Button variant="ghost" size="sm" class="fd:max-sm:h-11" :aria-label="sprintf(__('View details of %s'), htmlToText(plugin.name))" @click="showDetails(plugin)">
						{{ __('View details') }}
					</Button>
					<RepoPluginAction :plugin="plugin" :installed="installed" />
				</div>
			</div>
		</li>
	</ul>

	<Pagination v-if="!results.error.value" v-model="page" :total-pages="totalPages" class="fd:mt-6" />

	<PluginDetails :slug="detailsOpen && details ? details.slug : null" :name="details?.name" :icon="details ? repoIcon(details) : ''" @close="detailsOpen = false">
		<template v-if="details" #actions>
			<RepoPluginAction :plugin="details" :installed="installed" />
		</template>
	</PluginDetails>
</template>
