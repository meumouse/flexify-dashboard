<script setup lang="ts">
import { computed, ref } from 'vue';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import SearchBox from '@/modules/users/SearchBox.vue';
import { useRouteFilters } from '@/modules/users/useRouteFilters';
import { buttonClasses } from '@/ui/button';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FileUpload from '@/ui/FileUpload.vue';
import Icon from '@/ui/icons/Icon.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Tabs from '@/ui/Tabs.vue';
import PluginDetails from './PluginDetails.vue';
import PluginRepository from './PluginRepository.vue';
import PluginRow from './PluginRow.vue';
import { usePlugins, useUploadPlugin } from './api';
import { countViews, filterPlugins } from './plugins';

/**
 * The plugins screen: what is installed, what needs updating, and the directory to add more. The view
 * and the search are in the address, so the back gesture and a reload keep them.
 */

const DEFAULTS = { view: 'installed', search: '' };

const { filters, setFilters } = useRouteFilters(DEFAULTS);
const plugins = usePlugins();
const upload = useUploadPlugin();
/** Kept by file, so the card follows the list when an update changes the plugin under it. */
const details = ref<{ file: string; section?: string } | null>(null);

const all = computed(() => plugins.data.value ?? []);
const counts = computed(() => countViews(all.value));
const shown = computed(() => filterPlugins(all.value, filters.value.view, filters.value.search));
const open = computed(() => all.value.find((plugin) => plugin.slug === details.value?.file) ?? null);

const tabs = computed(() => [
	{ value: 'installed', label: __('Installed'), badge: counts.value.installed },
	{ value: 'active', label: __('Active'), badge: counts.value.active },
	{ value: 'inactive', label: __('Inactive'), badge: counts.value.inactive },
	{ value: 'updates', label: __('Updates'), badge: counts.value.updates },
	{ value: 'add', label: __('Add new') },
]);

const view = computed({ get: () => filters.value.view, set: (value: string) => setFilters({ view: value }) });
</script>

<template>
	<PageHeader :title="__('Plugins')" :description="sprintf(__('%s installed'), String(counts.installed))">
		<template #actions>
			<FileUpload variant="bare" accept=".zip,application/zip" :disabled="upload.isLoading.value" @select="(file: File) => upload.mutate(file)">
				<span :class="[buttonClasses('outline'), 'max-sm:h-11']" :aria-busy="upload.isLoading.value || undefined">
					<Icon icon="arrow-out-up-square-half" :size="18" />
					{{ upload.isLoading.value ? __('Uploading…') : __('Upload a ZIP') }}
				</span>
			</FileUpload>
		</template>
	</PageHeader>

	<Tabs v-model="view" :tabs="tabs" :label="__('Plugins')" class="mt-6">
		<PluginRepository v-if="view === 'add'" :installed="all" />

		<Card v-else flush>
			<div class="border-b border-ui-border p-4">
				<SearchBox :model-value="filters.search" :label="__('Search installed plugins')" :delay="0" class="w-full sm:max-w-sm" @update:model-value="(search: string) => setFilters({ search })" />
			</div>

			<div v-if="plugins.isPending.value" class="flex flex-col gap-2 p-4" role="status">
				<span class="sr-only">{{ __('Loading') }}</span>
				<Skeleton v-for="index in 6" :key="index" height="5rem" />
			</div>
			<!-- A failed load is not an empty list. -->
			<Notice v-else-if="plugins.error.value && !shown.length" tone="error" class="m-4">{{ errorMessage(plugins.error.value) }}</Notice>
			<EmptyState v-else-if="!shown.length" icon="extension" :title="__('No plugin here matches that.')" />
			<ul v-else class="divide-y divide-ui-border">
				<PluginRow v-for="plugin in shown" :key="plugin.slug" :plugin="plugin" @details="(section?: string) => (details = { file: plugin.slug, section })" />
			</ul>
		</Card>
	</Tabs>

	<PluginDetails :plugin="open" :section="details?.section" @close="details = null" />
</template>
