import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { useSessionStore } from '@/stores/session';
import type { SeoDraft, SeoForm, SeoPreview, SeoTarget, SeoValues } from './types';

/**
 * What the site's SEO plugin stores for an object, through `flexify-dashboard/v1/seo/*`.
 */

/** Main files of the SEO plugins the panel talks to, as the site lists its active plugins. */
const PLUGIN_FILES = [
	'seo-by-rank-math/rank-math.php',
	'wordpress-seo/wp-seo.php',
	'wordpress-seo-premium/wp-seo-premium.php',
	'all-in-one-seo-pack/all_in_one_seo_pack.php',
	'all-in-one-seo-pack-pro/all_in_one_seo_pack.php',
];

/**
 * Whether an SEO plugin is active on the site: without one nothing here is asked for. An active
 * plugin may still not be running (Rank Math before its setup), which the form says.
 */
export function useSeoActive(): boolean {
	const session = useSessionStore();

	return PLUGIN_FILES.some((file) => session.isPluginActive(file));
}

/** Key of the form of an object in the query cache. */
export function seoKey(target: Pick<SeoTarget, 'object' | 'id'> & Partial<SeoTarget>): unknown[] {
	// The type only tells apart objects that have no id yet.
	return ['seo', target.object, target.id, target.id ? '' : (target.type ?? '')];
}

/**
 * The SEO form of an object: which plugin, what is stored, and what a search engine would show.
 *
 * @param target The object, or `null` while there is none to ask about.
 */
export function useSeoForm(target: MaybeRefOrGetter<SeoTarget | null>) {
	const { panel } = useApi();
	const active = useSeoActive();
	const current = computed(() => toValue(target));

	return useQuery({
		key: () => seoKey(current.value ?? { object: 'post', id: 0 }) as never,
		enabled: () => active && current.value !== null,
		query: ({ signal }) => {
			const { object, id, type } = current.value as SeoTarget;

			return panel.request<SeoForm>('GET', `seo/form?${new URLSearchParams({ object, id: String(id), type })}`, undefined, { signal });
		},
	});
}

/**
 * Store values of an object. The answer is its form as it is now, which takes the place of the one
 * in the cache: the form is not asked a second time.
 */
export function useSaveSeo() {
	const { panel } = useApi();
	const cache = useQueryCache();

	return useMutation({
		mutation: ({ target, values }: { target: SeoTarget; values: Partial<SeoValues> }) => panel.request<SeoForm>('POST', 'seo/values', { ...target, values }),
		onSuccess: (form, { target }) => cache.setQueryData(seoKey(target) as never, form),
	});
}

/** What a search engine would show for what the screen holds, variables resolved by the plugin. */
export function useSeoPreviewRequest() {
	const { panel } = useApi();

	return (target: SeoTarget, title: string, description: string, draft: SeoDraft, signal?: AbortSignal) =>
		panel.request<SeoPreview>('POST', 'seo/preview', { ...target, title, description, draft }, { signal });
}
