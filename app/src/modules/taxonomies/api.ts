import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useNamespace } from '@/core/api';
import { query, type Page } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import { runInSequence } from '@/core/tasks';
import { useToasts } from '@/composables/useToasts';
import type { Term } from '@/shared/wp/termTree';
import { taxonomyScreen } from './screen';

/**
 * The terms of the taxonomy on screen, through `wp/v2` when the taxonomy has a route there and
 * through the panel's `terms/{taxonomy}` when it has none. Both answer a term the same way, so the
 * screen does not know which one it is talking to.
 */

/** Filters of a page of terms. */
export interface TermsParams {
	search: string;
	page: number;
	per_page: number;
	orderby: string;
	order: string;
}

/** What a term is created or updated with. */
export interface TermDraft {
	name: string;
	slug: string;
	description: string;
	parent: number;
}

const FIELDS = 'id,name,slug,description,parent,count,link';

/** The most terms a hierarchical taxonomy is read whole for: 100 per request, this many requests. */
const MAX_PAGES = 30;

const keys = {
	root: (taxonomy: string) => ['terms', taxonomy],
	page: (taxonomy: string, params: TermsParams) => ['terms', taxonomy, 'page', { ...params }],
	all: (taxonomy: string) => ['terms', taxonomy, 'all'],
};

function useTermsClient() {
	const screen = taxonomyScreen();

	return { screen, client: useNamespace(screen.rest.namespace), base: screen.rest.base };
}

/**
 * A page of terms, for a taxonomy without levels (tags can run to thousands, so the server pages).
 *
 * @param params The filters.
 * @param enabled Whether to ask at all.
 */
export function useTermsPage(params: MaybeRefOrGetter<TermsParams>, enabled: MaybeRefOrGetter<boolean> = true) {
	const { screen, client, base } = useTermsClient();

	return useQuery({
		key: () => keys.page(screen.name, toValue(params)),
		enabled: () => toValue(enabled),
		query: () => client.requestPage<Term>(`${base}${query({ ...toValue(params), hide_empty: 'false', _fields: FIELDS })}`),
		placeholderData: (previous) => previous,
	});
}

/**
 * Every term of the taxonomy. A tree cannot be drawn from one page of it, so a taxonomy with levels
 * is read whole, a hundred at a time.
 *
 * @param enabled Whether to ask at all.
 */
export function useAllTerms(enabled: MaybeRefOrGetter<boolean> = true) {
	const { screen, client, base } = useTermsClient();

	return useQuery({
		key: () => keys.all(screen.name),
		enabled: () => toValue(enabled),
		query: async () => {
			const terms: Term[] = [];
			let page: Page<Term>;
			let number = 1;

			do {
				page = await client.requestPage<Term>(`${base}${query({ page: number, per_page: 100, orderby: 'name', order: 'asc', hide_empty: 'false', _fields: FIELDS })}`);
				terms.push(...page.items);
				number += 1;
			} while (number <= page.totalPages && number <= MAX_PAGES);

			return terms;
		},
	});
}

/** Creating, changing and deleting terms; each one reports what happened and refreshes the lists. */
export function useTermMutations() {
	const { screen, client, base } = useTermsClient();
	const toasts = useToasts();
	const cache = useQueryCache();
	const refresh = () => refreshQueries(cache, keys.root(screen.name));

	/** A parent means nothing to a taxonomy without levels, and `wp/v2` refuses the field there. */
	const payload = (draft: TermDraft) => (screen.hierarchical ? draft : { name: draft.name, slug: draft.slug, description: draft.description });

	const save = useMutation({
		mutation: ({ id, draft }: { id: number; draft: TermDraft }) => client.request<Term>('POST', id ? `${base}/${id}` : base, payload(draft)),
		onSuccess: (_term, { id }) => {
			toasts.success(id ? __('Term updated') : __('Term added'));
			refresh();
		},
	});

	// Terms have no trash, and `wp/v2` says so by refusing a delete without `force`.
	const removeOne = (id: number) => client.request('DELETE', `${base}/${id}${query({ force: 'true' })}`);

	const remove = useMutation({
		mutation: (ids: number[]) => runInSequence(ids, removeOne),
		onSuccess: (failed, ids) => {
			if (failed) {
				toasts.error(__('Some terms could not be deleted.'));
			} else {
				toasts.success(ids.length === 1 ? __('Term deleted') : __('Terms deleted'));
			}

			refresh();
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});

	return { save, remove };
}
