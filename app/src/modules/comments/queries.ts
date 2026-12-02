import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { query } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import { runInSequence } from '@/modules/posts/listing';
import { STATUSES, queryStatus, type Comment, type CommentStatus, type CommentsParams } from './comments';
import { refreshQueries } from '@/core/queries';

/**
 * Comments, through the core REST routes.
 *
 * Each comment is asked to bring its post along (`_embed=up`), so a page of thirty shows what was
 * commented on without thirty more requests for it.
 */

export const commentKeys = {
	root: ['comments'],
	list: (params: CommentsParams) => ['comments', 'list', { ...params }],
	counts: (search: string) => ['comments', 'counts', search],
	one: (id: number) => ['comments', 'one', id],
};

/** A page of comments for the list filters. */
export function useComments(params: MaybeRefOrGetter<CommentsParams>) {
	const { wp } = useApi();

	return useQuery({
		key: () => commentKeys.list(toValue(params)),
		query: () => {
			const current = toValue(params);

			return wp.requestPage<Comment>(
				`comments${query({
					context: 'edit',
					_embed: 'up',
					page: current.page,
					per_page: current.per_page,
					search: current.search,
					order: current.order,
					orderby: current.orderby,
					status: queryStatus(current.status),
				})}`,
			);
		},
		placeholderData: (previous) => previous,
	});
}

/**
 * How many comments each status holds.
 *
 * There is no endpoint that counts them, so each status is asked for one comment and the total comes
 * back in the headers: four tiny requests instead of four full pages.
 */
export function useCommentCounts(search: MaybeRefOrGetter<string>) {
	const { wp } = useApi();

	return useQuery({
		key: () => commentKeys.counts(toValue(search)),
		query: async () => {
			const totals = await Promise.all(
				STATUSES.map((status) =>
					wp
						.requestPage<Comment>(`comments${query({ context: 'edit', status: queryStatus(status), search: toValue(search), per_page: 1, _fields: 'id' })}`)
						.then((page) => page.total)
						.catch(() => 0),
				),
			);

			return Object.fromEntries(STATUSES.map((status, index) => [status, totals[index]])) as Record<CommentStatus, number>;
		},
	});
}

/** One comment, with its post. */
export function useComment(id: MaybeRefOrGetter<number>) {
	const { wp } = useApi();

	return useQuery({
		key: () => commentKeys.one(toValue(id)),
		enabled: () => toValue(id) > 0,
		query: () => wp.request<Comment>('GET', `comments/${toValue(id)}${query({ context: 'edit', _embed: 'up' })}`),
	});
}

/** Every write of the screen, each followed by a toast and a refresh of what it touched. */
export function useCommentMutations() {
	const { wp } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	const refresh = () => refreshQueries(cache, commentKeys.root);

	const setStatus = (status: CommentStatus) => (id: number) => wp.request('POST', `comments/${id}`, { status });

	/** A comment in the trash is deleted for good; anything else is moved there first. */
	const remove = (force: boolean) => (id: number) => wp.request('DELETE', `comments/${id}${query({ force: force ? 'true' : '' })}`);

	const save = useMutation({
		mutation: ({ id, data }: { id: number; data: Record<string, unknown> }) => wp.request<Comment>('POST', `comments/${id}${query({ context: 'edit' })}`, data),
		onSuccess: () => {
			toasts.success(__('Comment updated'));
			void refresh();
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});

	const bulk = useMutation({
		mutation: ({ ids, action }: { ids: number[]; action: (id: number) => Promise<unknown>; message: string }) => runInSequence(ids, action),
		onSuccess: (failed, { message }) => {
			if (failed) {
				toasts.error(__('Some comments could not be updated.'));
			} else {
				toasts.success(message);
			}

			void refresh();
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});

	/**
	 * A reply from the person moderating. It is written as them (the REST API takes the author from
	 * the session) and lands approved, as a reply from wp-admin does.
	 */
	const reply = useMutation({
		mutation: ({ parent, content }: { parent: Comment; content: string }) => wp.request<Comment>('POST', 'comments', { post: parent.post, parent: parent.id, content, status: 'approved' }),
		onSuccess: () => {
			toasts.success(__('Reply sent'));
			void refresh();
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});

	return { save, bulk, reply, setStatus, remove, refresh };
}
