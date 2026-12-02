<script setup lang="ts">
import { useInfiniteQuery, useMutation } from '@pinia/colada';
import { computed, ref, watch } from 'vue';
import { useMediaPickerStore, type PickedMedia } from '@/composables/useMediaPicker';
import { useNamespace } from '@/core/api';
import { query } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FileUpload from '@/ui/FileUpload.vue';
import Input from '@/ui/Input.vue';
import Modal from '@/ui/Modal.vue';
import Notice from '@/ui/Notice.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Icon from '@/ui/icons/Icon.vue';

/**
 * Draws the media picker `useMediaPicker()` asked for: the library from `wp/v2/media` (the endpoint
 * the media screen reads, so there is one idea of what the library is), a search, a type filter and
 * an upload. Closing it any way but the confirm button answers with nothing.
 */

type Attachment = {
	id: number;
	source_url: string;
	mime_type: string;
	alt_text?: string;
	slug: string;
	title?: { rendered?: string };
	media_details?: { file?: string; sizes?: { thumbnail?: { source_url: string } } };
};

const PER_PAGE = 30;

const store = useMediaPickerStore();
const media = useNamespace('wp/v2');

const search = ref('');
const type = ref('image');
const chosen = ref<Attachment[]>([]);

const TYPES = [
	{ value: 'all', label: __('Every file') },
	{ value: 'image', label: __('Images') },
	{ value: 'video', label: __('Video') },
	{ value: 'audio', label: __('Audio') },
	{ value: 'application', label: __('Documents') },
];

const open = computed({
	get: () => store.pending !== null,
	set: (value: boolean) => {
		if (!value) {
			store.settle([]);
		}
	},
});

watch(
	() => store.pending,
	(pending) => {
		if (pending) {
			chosen.value = [];
			search.value = '';
			type.value = pending.type === '' ? 'all' : pending.type === 'document' ? 'application' : (pending.type ?? 'image');
		}
	},
);

const library = useInfiniteQuery({
	key: () => ['media-picker', search.value, type.value] as never,
	enabled: () => open.value,
	initialPageParam: 1,
	query: ({ pageParam }) =>
		media.requestPage<Attachment>(
			`media${query({ page: pageParam, per_page: PER_PAGE, search: search.value, media_type: type.value === 'all' ? '' : type.value, _fields: 'id,source_url,mime_type,alt_text,slug,title,media_details' })}`,
		),
	getNextPageParam: (page, _pages, pageParam) => (pageParam < page.totalPages ? pageParam + 1 : null),
});

const items = computed(() => (library.data.value?.pages ?? []).flatMap((page) => page.items));

const upload = useMutation({
	mutation: async (file: File) => {
		const body = new FormData();

		body.append('file', file);

		return media.request<Attachment>('POST', 'media', body);
	},
	onSuccess: (item) => {
		chosen.value = store.pending?.multiple ? [...chosen.value, item] : [item];
		void library.refetch();
	},
});

const thumbnail = (item: Attachment) => item.media_details?.sizes?.thumbnail?.source_url ?? item.source_url;
const fileName = (item: Attachment) => (item.media_details?.file ?? item.source_url).split('/').pop() ?? item.slug;

function toggle(item: Attachment): void {
	const selected = chosen.value.some((entry) => entry.id === item.id);

	chosen.value = selected ? chosen.value.filter((entry) => entry.id !== item.id) : store.pending?.multiple ? [...chosen.value, item] : [item];
}

function confirm(): void {
	store.settle(
		chosen.value.map<PickedMedia>((item) => ({ id: item.id, src: thumbnail(item), url: item.source_url, title: item.title?.rendered || fileName(item), alt: item.alt_text ?? '' })),
	);
}
</script>

<template>
	<Modal v-model:open="open" :title="store.pending?.title || __('Media library')" size="lg">
		<div class="mb-4 flex flex-wrap items-end gap-3">
			<Input v-model="search" type="search" icon="search" class="min-w-0 flex-1" :placeholder="__('Search the library')" :aria-label="__('Search the library')" />
			<Select v-model="type" :options="TYPES" :aria-label="__('File type')" />
		</div>

		<FileUpload class="mb-4" :label="__('Upload a file')" :disabled="upload.isLoading.value" @select="(file: File) => upload.mutate(file)" />
		<Notice v-if="upload.error.value" tone="error" class="mb-4">{{ errorMessage(upload.error.value) }}</Notice>

		<div v-if="library.isLoading.value" class="grid grid-cols-3 gap-3 @md:grid-cols-4 @2xl:grid-cols-6">
			<Skeleton v-for="index in 12" :key="index" height="6rem" rounded="card" />
		</div>
		<EmptyState v-else-if="!items.length" icon="image" :title="__('Nothing here')" :description="__('Upload a file or change the search.')" />
		<template v-else>
			<ul class="grid grid-cols-3 gap-3 @md:grid-cols-4 @2xl:grid-cols-6" data-fd-component="media-picker-grid">
				<li v-for="item in items" :key="item.id">
					<button
						type="button"
						:aria-pressed="chosen.some((entry) => entry.id === item.id)"
						:aria-label="item.title?.rendered || fileName(item)"
						:class="[
							'relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border bg-gray-50 transition-colors dark:bg-white/[0.03]',
							chosen.some((entry) => entry.id === item.id) ? 'border-brand-500 ring-2 ring-brand-500/30' : 'border-gray-200 hover:border-gray-300 dark:border-gray-800',
						]"
						@click="toggle(item)"
					>
						<img v-if="item.mime_type.startsWith('image/')" :src="thumbnail(item)" :alt="item.alt_text || ''" class="size-full object-cover" loading="lazy" />
						<span v-else class="flex flex-col items-center gap-1 p-2 text-center">
							<Icon icon="file" :size="24" class="text-gray-400" />
							<span class="line-clamp-2 text-theme-2xs text-gray-500">{{ fileName(item) }}</span>
						</span>
						<span v-if="chosen.some((entry) => entry.id === item.id)" class="absolute end-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-brand-600 text-white" aria-hidden="true">
							<Icon icon="check" :size="14" />
						</span>
					</button>
				</li>
			</ul>
			<div v-if="library.hasNextPage.value" class="mt-4 flex justify-center">
				<Button variant="outline" size="sm" :loading="library.isLoading.value" @click="library.loadNextPage()">{{ __('Load more') }}</Button>
			</div>
		</template>

		<template #footer>
			<Button variant="outline" @click="open = false">{{ __('Cancel') }}</Button>
			<Button :disabled="!chosen.length" @click="confirm">{{ store.pending?.button || __('Use this file') }}</Button>
		</template>
	</Modal>
</template>
