import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { query } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import { useSessionStore } from '@/stores/session';
import type { CalendarPost } from './calendar';
import { runInSequence } from '@/core/tasks';
import { buildPostsUrl, readPostsPayload } from './postsData';
import type { PostRow, PostsQuery } from './types';
import { refreshQueries } from '@/core/queries';

/**
 * Server data of the posts screen, cached by Pinia Colada. Every write goes through the core REST
 * routes, by each row's own `rest_base`: a page of search results can hold several post types.
 */

export const postKeys = {
	root: ['posts'],
	list: (params: PostsQuery) => ['posts', 'list', { ...params, categories: params.categories.join(',') }],
	calendar: (restBase: string, after: string) => ['posts', 'calendar', restBase, after],
	one: (restBase: string, id: number) => ['posts', 'one', restBase, id],
	authors: ['posts', 'authors'],
	terms: (taxonomy: string) => ['posts', 'terms', taxonomy],
};

/** The list, from the data page (see `buildPostsUrl`). */
export function usePostsList(params: MaybeRefOrGetter<PostsQuery>) {
	const { wp } = useApi();
	const session = useSessionStore();

	return useQuery({
		key: () => postKeys.list(toValue(params)),
		query: async () => readPostsPayload(await wp.requestUrl<unknown>('GET', buildPostsUrl(session.urls.admin, session.rest.nonce, toValue(params), session.user.id))),
		placeholderData: (previous) => previous,
	});
}

/** The posts dated inside a calendar's six weeks, drafts and scheduled included. */
export function useCalendarPosts(restBase: string, range: MaybeRefOrGetter<{ after: string; before: string }>) {
	const { wp } = useApi();

	return useQuery({
		key: () => postKeys.calendar(restBase, toValue(range).after),
		query: async () =>
			(
				await wp.requestPage<CalendarPost>(
					`${restBase}${query({ ...toValue(range), status: 'publish,future,draft,pending', per_page: 100, context: 'edit', _fields: 'id,title,status,date,link' })}`,
				)
			).items,
		placeholderData: (previous) => previous,
	});
}

/** One post in the edit context, for the quick edit. */
export function usePost(restBase: MaybeRefOrGetter<string>, id: MaybeRefOrGetter<number>) {
	const { wp } = useApi();

	return useQuery({
		key: () => postKeys.one(toValue(restBase), toValue(id)),
		enabled: () => toValue(id) > 0,
		query: () =>
			wp.request<{ id: number; title: { raw?: string; rendered: string }; slug: string; status: string; author: number; sticky?: boolean; parent?: number; menu_order?: number }>(
				'GET',
				// `sticky` only exists on posts, `parent` and `menu_order` on types with levels: a type without them simply leaves them out.
				`${toValue(restBase)}/${toValue(id)}${query({ context: 'edit', _fields: 'id,title,slug,status,author,sticky,parent,menu_order' })}`,
			),
	});
}

export type Choice = { value: string; label: string };

/** Every item of a post type with levels, for the choice of a parent. */
export function useParentCandidates(restBase: MaybeRefOrGetter<string>, enabled: MaybeRefOrGetter<boolean> = true) {
	const { wp } = useApi();

	return useQuery({
		key: () => ['posts', 'parents', toValue(restBase)],
		enabled: () => toValue(enabled),
		query: async () =>
			(
				await wp.requestPage<{ id: number; title: { rendered: string }; parent: number }>(
					`${toValue(restBase)}${query({ per_page: 100, orderby: 'title', order: 'asc', status: 'publish,draft,pending,private,future', context: 'edit', _fields: 'id,title,parent' })}`,
				)
			).items,
	});
}

/** The people who can write, as choices. */
export function useAuthors(enabled: MaybeRefOrGetter<boolean> = true) {
	const { wp } = useApi();

	return useQuery({
		key: postKeys.authors,
		enabled: () => toValue(enabled),
		staleTime: 300_000,
		query: async () =>
			(await wp.request<{ id: number; name: string }[]>('GET', `users${query({ who: 'authors', per_page: 100, orderby: 'name', _fields: 'id,name' })}`)).map<Choice>((user) => ({
				value: String(user.id),
				label: user.name,
			})),
	});
}

/** The terms of a taxonomy (`categories`, `tags`) as choices, the most used first. */
export function useTerms(taxonomy: 'categories' | 'tags', enabled: MaybeRefOrGetter<boolean> = true) {
	const { wp } = useApi();

	return useQuery({
		key: postKeys.terms(taxonomy),
		enabled: () => toValue(enabled),
		staleTime: 300_000,
		query: async () =>
			(await wp.request<{ id: number; name: string }[]>('GET', `${taxonomy}${query({ per_page: 100, orderby: 'count', order: 'desc', hide_empty: 'false', _fields: 'id,name' })}`)).map<Choice>(
				(term) => ({ value: String(term.id), label: term.name }),
			),
	});
}

/** The fields of a post that identify the original and when it was written. */
const OWN_FIELDS = ['id', 'date', 'date_gmt', 'guid', 'link', 'modified', 'modified_gmt', 'slug', '_links'];

/** Every write a post goes through from the screen. */
export function usePostMutations() {
	const { wp } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	const refresh = () => refreshQueries(cache, postKeys.root);
	const route = (post: Pick<PostRow, 'rest_base' | 'id'>) => `${post.rest_base}/${post.id}`;

	const update = useMutation({
		mutation: ({ post, data }: { post: Pick<PostRow, 'rest_base' | 'id'>; data: Record<string, unknown>; message?: string }) => wp.request('POST', route(post), data),
		onSuccess: (_result, { message }) => {
			toasts.success(message ?? __('Item updated'));
			void refresh();
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});

	const bulk = useMutation({
		mutation: ({ posts, action }: { posts: PostRow[]; action: (post: PostRow) => Promise<unknown>; message: string }) => runInSequence(posts, action),
		onSuccess: (failed, { posts, message }) => {
			if (failed) {
				toasts.error(sprintf(__('%1$s of %2$s failed.'), String(failed), String(posts.length)), { title: __('Some items could not be updated.') });
			} else {
				toasts.success(message);
			}

			void refresh();
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});

	return {
		update,
		bulk,
		refresh,
		/** A post in the trash is deleted for good; anything else is moved to the trash first. */
		remove: (post: PostRow) => wp.request('DELETE', `${route(post)}${query({ force: post.single_status === 'trash' ? 'true' : '' })}`),
		publish: (post: PostRow) => wp.request('POST', route(post), { status: 'publish' }),
		restore: (post: PostRow) => wp.request('POST', route(post), { status: 'draft' }),
		/**
		 * Delete everything in the trash of a post type, for good. The REST API has no "empty trash":
		 * the trash is read a hundred at a time and each item deleted, until a read comes back empty.
		 */
		emptyTrash: useMutation({
			mutation: async (restBase: string) => {
				let failed = 0;

				for (let round = 0; round < 50; round++) {
					const { items } = await wp.requestPage<{ id: number }>(`${restBase}${query({ status: 'trash', per_page: 100, context: 'edit', _fields: 'id' })}`);

					if (!items.length) {
						break;
					}

					const failures = await runInSequence(items, (item) => wp.request('DELETE', `${restBase}/${item.id}${query({ force: 'true' })}`));

					failed += failures;

					// What could not be deleted would be read again forever.
					if (failures === items.length) {
						break;
					}
				}

				return failed;
			},
			onSuccess: (failed) => {
				if (failed) {
					toasts.error(__('Some items could not be deleted.'));
				} else {
					toasts.success(__('Trash emptied'));
				}

				void refresh();
			},
			onError: (error) => toasts.error(errorMessage(error)),
		}),
		/** A draft copy of everything the edit context returns, but what belongs to the original. */
		duplicate: async (post: PostRow) => {
			const source = await wp.request<Record<string, unknown>>('GET', `${route(post)}${query({ context: 'edit' })}`);
			const title = (source.title as { raw?: string } | undefined)?.raw ?? '';
			const copy = Object.fromEntries(Object.entries(source).filter(([key]) => !OWN_FIELDS.includes(key)));

			return wp.request('POST', post.rest_base, { ...copy, title: `${title} (${__('copy')})`, status: 'draft' });
		},
		/** Reschedule a calendar post. */
		reschedule: useMutation({
			mutation: ({ restBase, post, date }: { restBase: string; post: CalendarPost; date: string; message: string }) => wp.request('POST', `${restBase}/${post.id}`, { date }),
			onSuccess: (_result, { message }) => {
				toasts.success(message);
				void refresh();
			},
			onError: (error) => toasts.error(errorMessage(error)),
		}),
	};
}
