<script setup lang="ts">
import { computed, ref } from 'vue';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import SearchBox from '@/ui/SearchBox.vue';
import { useRouteFilters } from '@/composables/useRouteFilters';
import Button from '@/ui/Button.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FileUpload from '@/ui/FileUpload.vue';
import Modal from '@/ui/Modal.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Tabs from '@/ui/Tabs.vue';
import ExtensionCard from './ExtensionCard.vue';
import PluginCard from './PluginCard.vue';
import PluginDetails from './PluginDetails.vue';
import PluginRepository from './PluginRepository.vue';
import { useExtensions, usePlugins, useUploadPlugin } from './api';
import { countViews, filterExtensions, filterPlugins } from './plugins';

/**
 * The plugins screen, as a grid of cards: what is installed (all, active, inactive, with updates),
 * the MeuMouse.com extensions from the MDS catalog, and the WordPress.org directory. "Add plugin"
 * offers the two ways in, a ZIP or the directory. The view and the search are in the address, so the
 * back gesture and a reload keep them.
 */

const DEFAULTS = { view: 'installed', search: '' };

const { filters, setFilters } = useRouteFilters(DEFAULTS);
const plugins = usePlugins();
const upload = useUploadPlugin();
const extensions = useExtensions(() => filters.value.view === 'meumouse');
const uploadOpen = ref(false);
/** Kept by file, so the card follows the list when an update changes the plugin under it. */
const details = ref<{ file: string; section?: string } | null>(null);

const all = computed(() => plugins.data.value ?? []);
const counts = computed(() => countViews(all.value));
const shown = computed(() => filterPlugins(all.value, filters.value.view, filters.value.search));
const shownExtensions = computed(() => filterExtensions(extensions.data.value?.items ?? [], filters.value.search));
const open = computed(() => all.value.find((plugin) => plugin.slug === details.value?.file) ?? null);

const tabs = computed(() => [
	{ value: 'installed', label: __('Installed'), badge: counts.value.installed },
	{ value: 'active', label: __('Active'), badge: counts.value.active },
	{ value: 'inactive', label: __('Inactive'), badge: counts.value.inactive },
	{ value: 'updates', label: __('Updates'), badge: counts.value.updates },
	{ value: 'meumouse', label: __('MeuMouse.com') },
	{ value: 'add', label: __('WordPress.org') },
]);

const view = computed({
	get: () => filters.value.view,
	// The installed views share one search; the directory searches something else, so crossing into it or out of it starts over.
	set: (value: string) => setFilters(value === 'add' || filters.value.view === 'add' ? { view: value, search: '' } : { view: value }),
});
const repositorySearch = computed({ get: () => filters.value.search, set: (search: string) => setFilters({ search }) });
const installedView = computed(() => !['meumouse', 'add'].includes(filters.value.view));

const addItems: DropdownItem[] = [
	{ id: 'upload', label: __('Upload plugin'), icon: 'arrow-out-up-square-half' },
	{ id: 'directory', label: __('Search WordPress.org'), icon: 'globe' },
];

function onAdd(id: string): void {
	if (id === 'upload') {
		uploadOpen.value = true;
	} else {
		setFilters({ view: 'add', search: '' });
	}
}

async function onUpload(file: File): Promise<void> {
	try {
		await upload.mutateAsync(file);
		uploadOpen.value = false;
	} catch {
		// The mutation already said what went wrong; the dialog stays for another file.
	}
}
</script>

<template>
	<PageHeader :title="__('Plugins')" :description="sprintf(__('%s installed'), String(counts.installed))">
		<template #actions>
			<Dropdown :items="addItems" :label="__('Add plugin')" sheet @select="onAdd">
				<template #trigger="{ toggle, attrs }">
					<Button icon="plus" icon-end="chevron-down" class="max-sm:h-11" v-bind="attrs" @click="toggle">{{ __('Add plugin') }}</Button>
				</template>
			</Dropdown>
		</template>
	</PageHeader>

	<Tabs v-model="view" :tabs="tabs" :label="__('Plugins')" class="mt-6">
		<div class="@container">
			<PluginRepository v-if="view === 'add'" v-model:search="repositorySearch" :installed="all" />

			<template v-else>
				<div class="mb-5">
					<SearchBox
						:model-value="filters.search"
						:label="installedView ? __('Search installed plugins') : __('Search MeuMouse.com extensions')"
						:delay="0"
						class="w-full sm:max-w-sm"
						@update:model-value="(search: string) => setFilters({ search })"
					/>
				</div>

				<template v-if="installedView">
					<div v-if="plugins.isPending.value" class="grid gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3" role="status">
						<span class="sr-only">{{ __('Loading') }}</span>
						<Skeleton v-for="index in 6" :key="index" height="13rem" rounded="card" />
					</div>
					<!-- A failed load is not an empty list. -->
					<Notice v-else-if="plugins.error.value && !shown.length" tone="error">{{ errorMessage(plugins.error.value) }}</Notice>
					<EmptyState v-else-if="!shown.length" icon="extension" :title="__('No plugin here matches that.')" />
					<ul v-else class="defer-offscreen grid gap-4 [--fd-defer-size:15rem] @2xl:grid-cols-2 @5xl:grid-cols-3" :aria-label="__('Installed plugins')">
						<PluginCard v-for="plugin in shown" :key="plugin.slug" :plugin="plugin" @details="(section?: string) => (details = { file: plugin.slug, section })" />
					</ul>
				</template>

				<template v-else>
					<Notice v-if="extensions.data.value?.stale && shownExtensions.length" tone="warning" class="mb-4">
						{{ __('MeuMouse.com did not answer just now: this is the list it gave last time.') }}
					</Notice>
					<div v-if="extensions.isPending.value" class="grid gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3" role="status">
						<span class="sr-only">{{ __('Loading') }}</span>
						<Skeleton v-for="index in 6" :key="index" height="13rem" rounded="card" />
					</div>
					<Notice v-else-if="extensions.error.value && !shownExtensions.length" tone="error">{{ errorMessage(extensions.error.value) }}</Notice>
					<EmptyState
						v-else-if="!shownExtensions.length"
						icon="extension"
						:title="extensions.data.value?.stale ? __('The MeuMouse.com catalog could not be reached.') : __('No extension here matches that.')"
					/>
					<ul v-else class="defer-offscreen grid gap-4 [--fd-defer-size:15rem] @2xl:grid-cols-2 @5xl:grid-cols-3" :aria-label="__('MeuMouse.com extensions')">
						<ExtensionCard v-for="extension in shownExtensions" :key="extension.slug" :extension="extension" />
					</ul>
				</template>
			</template>
		</div>
	</Tabs>

	<Modal v-model:open="uploadOpen" :title="__('Upload plugin')" size="sm">
		<p class="mb-4 text-theme-sm text-ui-muted">{{ __('A plugin in a .zip file can be installed here. It stays inactive until you turn it on.') }}</p>
		<FileUpload accept=".zip,application/zip" :disabled="upload.isLoading.value" :hint="upload.isLoading.value ? __('Uploading…') : __('A .zip file')" @select="onUpload" />
	</Modal>

	<PluginDetails :slug="open?.details_slug ?? null" :name="open?.Name" :icon="open?.icon" :plugin="open" :section="details?.section" @close="details = null" />
</template>
