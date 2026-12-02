import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { query } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import type { Notice } from './notices';
import { refreshQueries } from '@/core/queries';

/** The route of the notices post type, under `wp/v2`. */
const ROUTE = 'flexify-dashboard-notices';

/**
 * A page of notices, published and paused.
 *
 * @param params Search and page.
 */
export function useNotices(params: MaybeRefOrGetter<{ search: string; page: number; per_page: number }>) {
	const { wp } = useApi();

	return useQuery({
		key: () => ['notices', toValue(params)] as never,
		placeholderData: (previous) => previous,
		query: () => wp.requestPage<Notice>(`${ROUTE}${query({ context: 'edit', status: 'publish,draft', ...toValue(params) })}`),
	});
}

/**
 * One notice.
 *
 * @param id The notice, or `null` for a new one.
 */
export function useNotice(id: MaybeRefOrGetter<number | null>) {
	const { wp } = useApi();

	return useQuery({
		key: () => ['notice', toValue(id) ?? 0],
		enabled: () => Boolean(toValue(id)),
		query: ({ signal }) => wp.request<Notice>('GET', `${ROUTE}/${toValue(id)}?context=edit`, undefined, { signal }),
	});
}

/** Saving and deleting notices. The lists, and the notifications panel's own query, read again after. */
export function useNoticeMutations() {
	const { wp } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	const refresh = () => {
		refreshQueries(cache, ['notices']);
		refreshQueries(cache, ['notice']);
		refreshQueries(cache, ['admin-notices']);
	};

	const save = useMutation({
		mutation: ({ id, data }: { id?: number; data: Record<string, unknown> }) => wp.request<Notice>('POST', id ? `${ROUTE}/${id}?context=edit` : `${ROUTE}?context=edit`, data),
		onSuccess: (_notice, { id }) => {
			toasts.success(id ? __('Notice updated') : __('Notice created'));
			refresh();
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});

	const remove = useMutation({
		mutation: (id: number) => wp.request('DELETE', `${ROUTE}/${id}?force=true`),
		onSuccess: () => {
			toasts.success(__('Notice deleted'));
			refresh();
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});

	return { save, remove };
}
