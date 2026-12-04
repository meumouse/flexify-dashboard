import { useInfiniteQuery, useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { query } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import { runInSequence } from '@/core/tasks';
import { libraryParams, type LibraryFilters, type MediaAnalytics, type MediaItem, type MediaTag, type MediaUsage } from './media';
import { refreshQueries } from '@/core/queries';

/**
 * The media library, through the core REST routes plus the few the plugin adds for what core does not
 * answer: where a file is used, replacing a file, tags and bulk download.
 */

export const mediaKeys = {
	root: ['media'],
	library: (filters: LibraryFilters) => ['media', 'library', { ...filters }],
	item: (id: number) => ['media', 'item', id],
	usage: (id: number) => ['media', 'usage', id],
	tags: ['media', 'tags'],
	analytics: ['media', 'analytics'],
};

/**
 * The library a page at a time, each page added to the ones before it: a library is long and mostly
 * looked at by scrolling, so pages accumulate instead of replacing each other.
 */
export function useMediaLibrary(filters: MaybeRefOrGetter<LibraryFilters>) {
	const { wp } = useApi();

	return useInfiniteQuery({
		key: () => mediaKeys.library(toValue(filters)),
		initialPageParam: 1,
		query: ({ pageParam }) => wp.requestPage<MediaItem>(`media${query(libraryParams(toValue(filters), pageParam))}`),
		getNextPageParam: (last, _pages, pageParam) => (pageParam < last.totalPages ? pageParam + 1 : null),
	});
}

/** Counts of the whole library, for the overview. */
export function useMediaAnalytics() {
	const { panel } = useApi();

	return useQuery({
		key: mediaKeys.analytics,
		staleTime: 300_000,
		query: () => panel.request<MediaAnalytics>('GET', 'media-analytics'),
	});
}

/** One file, in the edit context. */
export function useMediaItem(id: MaybeRefOrGetter<number>) {
	const { wp } = useApi();

	return useQuery({
		key: () => mediaKeys.item(toValue(id)),
		enabled: () => toValue(id) > 0,
		query: () => wp.request<MediaItem>('GET', `media/${toValue(id)}${query({ context: 'edit' })}`),
	});
}

/** Every media tag, as choices. */
export function useMediaTags() {
	const { panel } = useApi();

	return useQuery({
		key: mediaKeys.tags,
		staleTime: 60_000,
		query: async () => {
			const result = await panel.request<{ tags?: MediaTag[] } | MediaTag[]>('GET', 'media/tags');
			const tags = Array.isArray(result) ? result : (result.tags ?? []);

			return tags.map((tag) => ({ value: String(tag.id), label: tag.name }));
		},
	});
}

/** Where a file is used on the site. */
export function useMediaUsage(id: MaybeRefOrGetter<number>) {
	const { panel } = useApi();

	return useQuery({
		key: () => mediaKeys.usage(toValue(id)),
		enabled: () => toValue(id) > 0,
		query: async () => {
			const result = await panel.request<{ usage?: MediaUsage[] } | MediaUsage[]>('GET', `media/${toValue(id)}/usage`);

			return Array.isArray(result) ? result : (result.usage ?? []);
		},
	});
}

/** Every write of the screen, each followed by a toast and a refresh of the library. */
export function useMediaMutations() {
	const { wp, panel } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	const refresh = () => refreshQueries(cache, mediaKeys.root);

	const save = useMutation({
		mutation: ({ id, data }: { id: number; data: Record<string, unknown>; message?: string }) => wp.request<MediaItem>('POST', `media/${id}${query({ context: 'edit' })}`, data),
		onSuccess: (_item, { message }) => {
			toasts.success(message ?? __('File updated'));
			void refresh();
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});

	/**
	 * One file sent to the library, with the share sent reported as it goes. Nothing is toasted and the
	 * library is not refreshed here: the upload dialog sends a queue of these, shows each outcome on
	 * the file's own row and refreshes once, when the queue is through.
	 */
	const upload = useMutation({
		mutation: ({ file, onProgress }: { file: File; onProgress?: (sent: number) => void }) => {
			const body = new FormData();

			body.append('file', file, file.name);

			return wp.upload<MediaItem>('media', body, onProgress);
		},
	});

	const bulk = useMutation({
		mutation: ({ ids, action }: { ids: number[]; action: (id: number) => Promise<unknown>; message: string }) => runInSequence(ids, action),
		onSuccess: (failed, { message }) => {
			if (failed) {
				toasts.error(__('Some files could not be updated.'));
			} else {
				toasts.success(message);
			}

			void refresh();
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});

	const replace = useMutation({
		mutation: ({ id, file }: { id: number; file: File }) => {
			const body = new FormData();

			body.append('media_id', String(id));
			body.append('file', file, file.name);

			return panel.request('POST', 'media/replace', body);
		},
		onSuccess: () => {
			toasts.success(__('File replaced'));
			void refresh();
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});

	const setTags = useMutation({
		/** `names` are tags to create (or find by name) and add along with `tags`. */
		mutation: ({ id, tags, names = [] }: { id: number; tags: number[]; names?: string[] }) => panel.request('POST', `media/${id}/tags`, { tag_ids: tags, tag_names: names }),
		onSuccess: () => {
			toasts.success(__('Tags updated'));
			void refresh();
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});

	return {
		save,
		upload,
		bulk,
		replace,
		setTags,
		refresh,
		/** Attachments have no trash: deleting one asks for `force` or WordPress refuses. */
		remove: (id: number) => wp.request('DELETE', `media/${id}${query({ force: 'true' })}`),
		/** A zip of the files, prepared by the server; its address comes back. */
		prepareDownload: (ids: number[]) => panel.request<{ download_url?: string }>('POST', 'media/bulk-download', { media_ids: ids }),
	};
}
