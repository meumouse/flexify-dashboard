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
		<div class="fd:mb-4 fd:flex fd:flex-wrap fd:items-end fd:gap-3">
			<Input v-model="search" type="search" icon="search" class="fd:min-w-0 fd:flex-1" :placeholder="__('Search the library')" :aria-label="__('Search the library')" />
			<Select v-model="type" :options="TYPES" :aria-label="__('File type')" />
		</div>

		<FileUpload class="fd:mb-4" :label="__('Upload a file')" :disabled="upload.isLoading.value" @select="(file: File) => upload.mutate(file)" />
		<Notice v-if="upload.error.value" tone="error" class="fd:mb-4">{{ errorMessage(upload.error.value) }}</Notice>

		<div v-if="library.isLoading.value" class="fd:grid fd:grid-cols-3 fd:gap-3 fd:@md:grid-cols-4 fd:@2xl:grid-cols-6">
			<Skeleton v-for="index in 12" :key="index" height="6rem" rounded="card" />
		</div>
		<EmptyState v-else-if="!items.length" icon="image" :title="__('Nothing here')" :description="__('Upload a file or change the search.')" />
		<template v-else>
			<ul class="fd:grid fd:grid-cols-3 fd:gap-3 fd:@md:grid-cols-4 fd:@2xl:grid-cols-6" data-fd-component="media-picker-grid">
				<li v-for="item in items" :key="item.id">
					<button
						type="button"
						:aria-pressed="chosen.some((entry) => entry.id === item.id)"
						:aria-label="item.title?.rendered || fileName(item)"
						:class="[
							'fd:relative fd:flex fd:aspect-square fd:w-full fd:items-center fd:justify-center fd:overflow-hidden fd:rounded-xl fd:border fd:bg-gray-50 fd:transition-colors fd:dark:bg-white/[0.03]',
							chosen.some((entry) => entry.id === item.id) ? 'fd:border-brand-500 fd:ring-2 fd:ring-brand-500/30' : 'fd:border-gray-200 fd:hover:border-gray-300 fd:dark:border-gray-800',
						]"
						@click="toggle(item)"
					>
						<img v-if="item.mime_type.startsWith('image/')" :src="thumbnail(item)" :alt="item.alt_text || ''" class="fd:size-full fd:object-cover" loading="lazy" />
						<span v-else class="fd:flex fd:flex-col fd:items-center fd:gap-1 fd:p-2 fd:text-center">
							<Icon icon="file" :size="24" class="fd:text-gray-400" />
							<span class="fd:line-clamp-2 fd:text-theme-2xs fd:text-gray-500">{{ fileName(item) }}</span>
						</span>
						<span v-if="chosen.some((entry) => entry.id === item.id)" class="fd:absolute fd:end-1.5 fd:top-1.5 fd:flex fd:size-5 fd:items-center fd:justify-center fd:rounded-full fd:bg-brand-600 fd:text-white" aria-hidden="true">
							<Icon icon="check" :size="14" />
						</span>
					</button>
				</li>
			</ul>
			<div v-if="library.hasNextPage.value" class="fd:mt-4 fd:flex fd:justify-center">
				<Button variant="outline" size="sm" :loading="library.isLoading.value" @click="library.loadNextPage()">{{ __('Load more') }}</Button>
			</div>
		</template>

		<template #footer>
			<Button variant="outline" @click="open = false">{{ __('Cancel') }}</Button>
			<Button :disabled="!chosen.length" @click="confirm">{{ store.pending?.button || __('Use this file') }}</Button>
		</template>
	</Modal>
</template>
