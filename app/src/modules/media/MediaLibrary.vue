<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useListExtensions } from '@/composables/useListExtensions';
import { useToasts } from '@/composables/useToasts';
import { ApiError } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import BulkBar from '@/modules/posts/BulkBar.vue';
import ChoiceList from '@/modules/posts/ChoiceList.vue';
import { useRouteFilters } from '@/composables/useRouteFilters';
import { useSearchDraft } from '@/composables/useSearchDraft';
import { useSelection } from '@/composables/useSelection';
import Badge from '@/ui/Badge.vue';
import BulkActionsMenu from '@/ui/BulkActionsMenu.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import LoadMore from '@/ui/LoadMore.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Popover from '@/ui/Popover.vue';
import Select from '@/ui/Select.vue';
import Switch from '@/ui/Switch.vue';
import Tabs from '@/ui/Tabs.vue';
import Icon from '@/ui/icons/Icon.vue';
import MediaBulkEdit from './MediaBulkEdit.vue';
import MediaGrid from './MediaGrid.vue';
import MediaOverview from './MediaOverview.vue';
import MediaUpload from './MediaUpload.vue';
import { LIBRARY_DEFAULTS, typeTabs, type LibraryFilters } from './media';
import { useMediaLibrary, useMediaMutations, useMediaTags } from './queries';

/**
 * The media library: everything uploaded to the site, what can be filtered out of it, and what can be
 * done to a handful of files at once. Files are uploaded in a dialog, opened with the button or by
 * dropping them anywhere on the screen. On a phone the tiles are two to a row, the filters open as a
 * sheet, and a file opens on its own route; back returns here with the filters as they were.
 */
const confirm = useConfirm();
const toasts = useToasts();
const { filters, setFilters } = useRouteFilters<LibraryFilters>(LIBRARY_DEFAULTS);

const library = useMediaLibrary(filters);
const tags = useMediaTags();
const { bulk, remove, prepareDownload } = useMediaMutations();

const items = computed(() => (library.data.value?.pages ?? []).flatMap((page) => page.items));
const total = computed(() => library.data.value?.pages[0]?.total ?? 0);
const view = computed(() => (filters.value.view === 'list' ? 'list' : 'grid'));
const { selected, all, toggle, clear } = useSelection(() => items.value.map((item) => item.id));

// The bulk actions other plugins add to WordPress's library. A grid has no columns to add to.
const extensions = useListExtensions({ list: 'media' }, () => items.value.map((item) => item.id), {
	columns: false,
	onDone: () => {
		clear();
		void library.refetch();
	},
});

function apply(patch: Partial<LibraryFilters>): void {
	clear();
	setFilters(patch);
}

const search = useSearchDraft(
	() => filters.value.search,
	(value) => apply({ search: value }),
);

const type = computed({ get: () => filters.value.type, set: (value: string) => apply({ type: value }) });
const since = computed({ get: () => filters.value.since, set: (value: string) => apply({ since: value }) });
const unused = computed({ get: () => filters.value.unused === '1', set: (value: boolean) => apply({ unused: value ? '1' : '' }) });
const chosenTags = computed({
	get: () => filters.value.tags.split(',').filter(Boolean).map(Number),
	set: (ids: number[]) => apply({ tags: ids.join(',') }),
});
const sort = computed({
	get: () => `${filters.value.orderby}:${filters.value.order}`,
	set: (value: string) => {
		const [orderby, order] = value.split(':');

		apply({ orderby, order });
	},
});

const sinceOptions = [
	{ value: 'all', label: __('Any date') },
	{ value: 'today', label: __('Today') },
	{ value: 'week', label: __('Last 7 days') },
	{ value: 'month', label: __('Last 30 days') },
	{ value: 'year', label: __('Last year') },
];

const sortOptions = [
	{ value: 'date:desc', label: __('Newest first') },
	{ value: 'date:asc', label: __('Oldest first') },
	{ value: 'title:asc', label: __('Name A–Z') },
	{ value: 'title:desc', label: __('Name Z–A') },
];

/** The filters in use, each with a way to drop it. The type is a tab, so it stays when they are cleared. */
const activeFilters = computed(() => [
	...(filters.value.since !== 'all' ? [{ key: 'since', label: sinceOptions.find((option) => option.value === filters.value.since)?.label ?? '', clear: { since: 'all' } }] : []),
	...(chosenTags.value.length ? [{ key: 'tags', label: sprintf(__('Tags: %d'), chosenTags.value.length), clear: { tags: '' } }] : []),
	...(unused.value ? [{ key: 'unused', label: __('Unused only'), clear: { unused: '' } }] : []),
]);

// The next page is asked for when the end of the list comes into sight: that is what scrolling a
// library looks like from the browser's side. The button under the list does the same by hand.
const sentinel = ref<HTMLElement | null>(null);
let observer: IntersectionObserver | null = null;

watch(
	sentinel,
	(element) => {
		observer?.disconnect();

		if (!element || typeof IntersectionObserver === 'undefined') {
			return;
		}

		observer = new IntersectionObserver(([entry]) => {
			if (entry.isIntersecting && library.hasNextPage.value && !library.isLoading.value) {
				void library.loadNextPage();
			}
		});
		observer.observe(element);
	},
	{ flush: 'post' },
);

onBeforeUnmount(() => observer?.disconnect());

// Upload: the dialog owns the queue. A drop anywhere on the screen opens it with the files already
// in it, waiting to be sent like the ones picked there.
const uploadOpen = ref(false);
const uploader = ref<InstanceType<typeof MediaUpload> | null>(null);

const dragging = ref(false);

function onDragOver(event: DragEvent): void {
	// With the dialog open the drop belongs to its own drop zone, which sits inside this element.
	if (!uploadOpen.value && event.dataTransfer?.types.includes('Files')) {
		event.preventDefault();
		dragging.value = true;
	}
}

function onDrop(event: DragEvent): void {
	event.preventDefault();
	dragging.value = false;

	if (uploadOpen.value) {
		return;
	}

	[...(event.dataTransfer?.files ?? [])].forEach((file) => uploader.value?.add(file));
	uploadOpen.value = true;
}

const bulkEditOpen = ref(false);

async function askThenDelete(): Promise<void> {
	const ids = [...selected.value];
	const confirmed = await confirm({
		title: __('Delete these files?'),
		message: sprintf(__('%d file(s) will be deleted for good. The media library has no trash.'), ids.length),
		confirmLabel: __('Delete permanently'),
		danger: true,
	});

	if (confirmed) {
		bulk.mutate({ ids, action: remove, message: __('Files deleted') });
		clear();
	}
}

async function download(): Promise<void> {
	try {
		const result = await prepareDownload(selected.value);

		if (!result?.download_url) {
			throw new ApiError(__('The download could not be prepared.'), 'no_download', 0);
		}

		// The browser downloads it; nothing of the file passes through the screen.
		const link = document.createElement('a');

		link.href = result.download_url;
		link.download = '';
		document.body.append(link);
		link.click();
		link.remove();
		toasts.success(__('Download started'));
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}
</script>

<template>
	<div class="fd:relative" @dragover="onDragOver" @dragleave.self="dragging = false" @drop="onDrop">
		<PageHeader :title="__('Media')" :description="sprintf(__('%s file(s)'), String(total))">
			<template #actions>
				<Button icon="arrow-out-up-square-half" class="fd:max-sm:min-h-11" @click="uploadOpen = true">{{ __('Upload') }}</Button>
			</template>
		</PageHeader>

		<MediaOverview class="fd:mt-6" :active="filters.type" @pick="(value) => (type = value)" />

		<Card flush class="fd:mt-6">
			<div class="fd:flex fd:flex-col fd:gap-4 fd:p-4 fd:md:p-5">
				<Tabs v-model="type" :tabs="typeTabs()" :label="__('File type')">
					<div class="fd:flex fd:flex-col fd:gap-3 fd:@container">
						<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3">
							<Input v-model="search" type="search" icon="search" class="fd:w-full fd:sm:w-72" :placeholder="__('Search the library')" :aria-label="__('Search the library')" />

							<Popover :label="__('Filters')" width="20rem" align="start" sheet>
								<template #trigger="{ toggle: openFilters, attrs }">
									<Button variant="outline" icon="filter" class="fd:max-sm:min-h-11" v-bind="attrs" @click="openFilters">
										{{ __('Filters') }}<span v-if="activeFilters.length" class="fd:text-ui-muted">({{ activeFilters.length }})</span>
									</Button>
								</template>
								<div class="fd:flex fd:flex-col fd:gap-4 fd:p-4">
									<FormField :label="__('Uploaded')"><Select v-model="since" :options="sinceOptions" /></FormField>
									<FormField group :label="__('Tags')">
										<ChoiceList v-model="chosenTags" :options="tags.data.value ?? []" :loading="tags.isPending.value" :empty="__('No tags yet.')" />
									</FormField>
									<FormField inline :label="__('Unused only')"><Switch v-model="unused" /></FormField>
									<FormField :label="__('Sort')"><Select v-model="sort" :options="sortOptions" /></FormField>
								</div>
							</Popover>

							<div class="fd:flex fd:items-center fd:gap-2 fd:sm:ms-auto">
								<Checkbox v-if="items.length" v-model="all" :label="__('Select all')" />
								<IconButton
									:icon="view === 'grid' ? 'list' : 'grid'"
									:label="view === 'grid' ? __('List view') : __('Grid view')"
									variant="outline"
									@click="setFilters({ view: view === 'grid' ? 'list' : 'grid' })"
								/>
							</div>
						</div>

						<div v-if="activeFilters.length" class="fd:flex fd:flex-wrap fd:items-center fd:gap-2">
							<button
								v-for="filter in activeFilters"
								:key="filter.key"
								type="button"
								class="fd:inline-flex fd:min-h-8 fd:items-center fd:rounded-full fd:max-sm:min-h-11"
								:aria-label="sprintf(__('Remove the filter %s'), filter.label)"
								@click="apply(filter.clear)"
							>
								<Badge tone="info" icon="x">{{ filter.label }}</Badge>
							</button>
							<Button variant="ghost" size="sm" @click="apply({ since: 'all', unused: '', tags: '' })">{{ __('Clear filters') }}</Button>
						</div>

						<BulkBar v-if="selected.length" :count="selected.length" @clear="clear">
							<Button variant="outline" size="sm" icon="edit" class="fd:max-sm:min-h-11" @click="bulkEditOpen = true">{{ __('Edit') }}</Button>
							<Button variant="outline" size="sm" icon="arrow-in-down-square-half" class="fd:max-sm:min-h-11" @click="download">{{ __('Download') }}</Button>
							<BulkActionsMenu :actions="extensions.bulkActions.value" :loading="extensions.isRunning.value" @select="extensions.run($event, selected)" />
							<Button variant="danger" size="sm" icon="trash" class="fd:max-sm:min-h-11" @click="askThenDelete">{{ __('Delete') }}</Button>
						</BulkBar>

						<Notice v-if="library.error.value" tone="error">{{ errorMessage(library.error.value) }}</Notice>

						<MediaGrid :items="items" :view="view" :selected="selected" :loading="library.isPending.value" @select="toggle" />

						<div ref="sentinel" aria-hidden="true" />
						<LoadMore :shown="items.length" :total="total" :loading="library.isLoading.value" @more="library.loadNextPage()" />
					</div>
				</Tabs>
			</div>
		</Card>

		<div v-if="dragging" class="fd:pointer-events-none fd:fixed fd:inset-0 fd:z-50 fd:flex fd:items-center fd:justify-center fd:bg-ui-primary/10 fd:backdrop-blur-sm" aria-hidden="true">
			<div class="fd:rounded-2xl fd:border-2 fd:border-dashed fd:border-ui-primary fd:bg-ui-surface fd:px-10 fd:py-8 fd:text-center">
				<Icon icon="arrow-out-up-square-half" :size="32" class="fd:mx-auto fd:mb-2 fd:text-ui-primary" />
				<p class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ __('Drop the files to upload them') }}</p>
			</div>
		</div>

		<MediaUpload ref="uploader" v-model:open="uploadOpen" />

		<MediaBulkEdit v-model:open="bulkEditOpen" :ids="selected" @done="clear" />
	</div>
</template>
