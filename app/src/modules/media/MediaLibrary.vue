<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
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
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import FileUpload from '@/ui/FileUpload.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import LoadMore from '@/ui/LoadMore.vue';
import Modal from '@/ui/Modal.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Popover from '@/ui/Popover.vue';
import Progress from '@/ui/Progress.vue';
import Select from '@/ui/Select.vue';
import Switch from '@/ui/Switch.vue';
import Tabs from '@/ui/Tabs.vue';
import { buttonClasses } from '@/ui/button';
import Icon from '@/ui/icons/Icon.vue';
import MediaBulkEdit from './MediaBulkEdit.vue';
import MediaGrid from './MediaGrid.vue';
import MediaOverview from './MediaOverview.vue';
import { LIBRARY_DEFAULTS, typeTabs, type LibraryFilters } from './media';
import { useMediaLibrary, useMediaMutations, useMediaTags } from './queries';

/**
 * The media library: everything uploaded to the site, what can be filtered out of it, and what can be
 * done to a handful of files at once. Files are uploaded with the button or by dropping them anywhere
 * on the screen. On a phone the tiles are two to a row, the filters open as a sheet, and a file opens
 * on its own route; back returns here with the filters as they were.
 */
const confirm = useConfirm();
const toasts = useToasts();
const { filters, setFilters } = useRouteFilters<LibraryFilters>(LIBRARY_DEFAULTS);

const library = useMediaLibrary(filters);
const tags = useMediaTags();
const { upload, bulk, remove, prepareDownload } = useMediaMutations();

const items = computed(() => (library.data.value?.pages ?? []).flatMap((page) => page.items));
const total = computed(() => library.data.value?.pages[0]?.total ?? 0);
const view = computed(() => (filters.value.view === 'list' ? 'list' : 'grid'));
const { selected, all, toggle, clear } = useSelection(() => items.value.map((item) => item.id));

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

// Upload: the picker and a drop hand over files one at a time; the ones that arrive together go up
// together, in one queue with one progress dialog.
const progress = ref<{ done: number; total: number; name: string } | null>(null);
const incoming: File[] = [];

function receive(file: File): void {
	incoming.push(file);

	if (incoming.length === 1) {
		queueMicrotask(() => send(incoming.splice(0)));
	}
}

async function send(files: File[]): Promise<void> {
	if (!files.length) {
		return;
	}

	await upload.mutateAsync({ files, onProgress: (done, count, name) => (progress.value = { done, total: count, name }) }).catch(() => undefined);
	progress.value = null;
}

const progressOpen = computed({ get: () => progress.value !== null, set: () => undefined });

const dragging = ref(false);

function onDragOver(event: DragEvent): void {
	if (event.dataTransfer?.types.includes('Files')) {
		event.preventDefault();
		dragging.value = true;
	}
}

function onDrop(event: DragEvent): void {
	event.preventDefault();
	dragging.value = false;
	[...(event.dataTransfer?.files ?? [])].forEach(receive);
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
	<div class="relative" @dragover="onDragOver" @dragleave.self="dragging = false" @drop="onDrop">
		<PageHeader :title="__('Media')" :description="sprintf(__('%s file(s)'), String(total))">
			<template #actions>
				<FileUpload variant="bare" multiple :label="__('Upload')" :disabled="upload.isLoading.value" @select="receive">
					<span :class="[buttonClasses('primary'), 'max-sm:min-h-11']" aria-hidden="true"><Icon icon="arrow-out-up-square-half" :size="18" />{{ __('Upload') }}</span>
				</FileUpload>
			</template>
		</PageHeader>

		<MediaOverview class="mt-6" :active="filters.type" @pick="(value) => (type = value)" />

		<Card flush class="mt-6">
			<div class="flex flex-col gap-4 p-4 md:p-5">
				<Tabs v-model="type" :tabs="typeTabs()" :label="__('File type')">
					<div class="flex flex-col gap-3 @container">
						<div class="flex flex-wrap items-center gap-3">
							<Input v-model="search" type="search" icon="search" class="w-full sm:w-72" :placeholder="__('Search the library')" :aria-label="__('Search the library')" />

							<Popover :label="__('Filters')" width="20rem" align="start" sheet>
								<template #trigger="{ toggle: openFilters, attrs }">
									<Button variant="outline" icon="filter" class="max-sm:min-h-11" v-bind="attrs" @click="openFilters">
										{{ __('Filters') }}<span v-if="activeFilters.length" class="text-ui-muted">({{ activeFilters.length }})</span>
									</Button>
								</template>
								<div class="flex flex-col gap-4 p-4">
									<FormField :label="__('Uploaded')"><Select v-model="since" :options="sinceOptions" /></FormField>
									<FormField group :label="__('Tags')">
										<ChoiceList v-model="chosenTags" :options="tags.data.value ?? []" :loading="tags.isPending.value" :empty="__('No tags yet.')" />
									</FormField>
									<FormField inline :label="__('Unused only')"><Switch v-model="unused" /></FormField>
									<FormField :label="__('Sort')"><Select v-model="sort" :options="sortOptions" /></FormField>
								</div>
							</Popover>

							<div class="flex items-center gap-2 sm:ms-auto">
								<Checkbox v-if="items.length" v-model="all" :label="__('Select all')" />
								<IconButton
									:icon="view === 'grid' ? 'list' : 'grid'"
									:label="view === 'grid' ? __('List view') : __('Grid view')"
									variant="outline"
									@click="setFilters({ view: view === 'grid' ? 'list' : 'grid' })"
								/>
							</div>
						</div>

						<div v-if="activeFilters.length" class="flex flex-wrap items-center gap-2">
							<button
								v-for="filter in activeFilters"
								:key="filter.key"
								type="button"
								class="inline-flex min-h-8 items-center rounded-full max-sm:min-h-11"
								:aria-label="sprintf(__('Remove the filter %s'), filter.label)"
								@click="apply(filter.clear)"
							>
								<Badge tone="info" icon="x">{{ filter.label }}</Badge>
							</button>
							<Button variant="ghost" size="sm" @click="apply({ since: 'all', unused: '', tags: '' })">{{ __('Clear filters') }}</Button>
						</div>

						<BulkBar v-if="selected.length" :count="selected.length" @clear="clear">
							<Button variant="outline" size="sm" icon="edit" class="max-sm:min-h-11" @click="bulkEditOpen = true">{{ __('Edit') }}</Button>
							<Button variant="outline" size="sm" icon="arrow-in-down-square-half" class="max-sm:min-h-11" @click="download">{{ __('Download') }}</Button>
							<Button variant="danger" size="sm" icon="trash" class="max-sm:min-h-11" @click="askThenDelete">{{ __('Delete') }}</Button>
						</BulkBar>

						<Notice v-if="library.error.value" tone="error">{{ errorMessage(library.error.value) }}</Notice>

						<MediaGrid :items="items" :view="view" :selected="selected" :loading="library.isPending.value" @select="toggle" />

						<div ref="sentinel" aria-hidden="true" />
						<LoadMore :shown="items.length" :total="total" :loading="library.isLoading.value" @more="library.loadNextPage()" />
					</div>
				</Tabs>
			</div>
		</Card>

		<div v-if="dragging" class="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-ui-primary/10 backdrop-blur-sm" aria-hidden="true">
			<div class="rounded-2xl border-2 border-dashed border-ui-primary bg-ui-surface px-10 py-8 text-center">
				<Icon icon="arrow-out-up-square-half" :size="32" class="mx-auto mb-2 text-ui-primary" />
				<p class="text-theme-sm font-medium text-ui-text">{{ __('Drop the files to upload them') }}</p>
			</div>
		</div>

		<Modal v-model:open="progressOpen" :title="__('Uploading')" size="sm" persistent>
			<p class="mb-3 truncate text-theme-sm text-ui-muted">{{ progress?.name }}</p>
			<Progress :value="progress && progress.total ? (progress.done / progress.total) * 100 : 0" :label="__('Uploading')" />
			<p class="mt-2 text-theme-xs text-ui-muted">{{ sprintf(__('%1$s of %2$s'), String(progress?.done ?? 0), String(progress?.total ?? 0)) }}</p>
		</Modal>

		<MediaBulkEdit v-model:open="bulkEditOpen" :ids="selected" @done="clear" />
	</div>
</template>
