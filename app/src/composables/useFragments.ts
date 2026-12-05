import { useQuery, type EntryKey } from '@pinia/colada';
import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { buildFragmentsUrl, readFragments, type FragmentRegion, type Fragments } from '@/shared/wp/fragments';
import { useSessionStore } from '@/stores/session';

export interface FragmentsOptions {
	/** Key the query sits under. With the screen's own key, whatever refreshes the screen refreshes its fragments. */
	rootKey?: MaybeRefOrGetter<EntryKey>;
	/** Whether to ask at all: false while the object the region is about is not known. */
	enabled?: MaybeRefOrGetter<boolean>;
}

/**
 * What other plugins print, for reading, on the hooks of a native screen, for the panel's screen of
 * the same thing (`Rest\ScreenFragments`): a block under an order's address, a row under a plugin.
 *
 * A plugin does nothing new to show up: it uses the hooks of the native screen. A screen that fails
 * to read its fragments is a screen without them, never a screen that fails.
 *
 * @param target The region of the admin, and the object or the tab when it has one.
 * @param options Where the query sits and when it runs.
 */
export function useFragments(target: MaybeRefOrGetter<FragmentRegion>, options: FragmentsOptions = {}) {
	const { wp } = useApi();
	const session = useSessionStore();

	const query = useQuery<Fragments>({
		key: () => [...(toValue(options.rootKey) ?? ['fragments']), 'fragments', toValue(target).region, toValue(target).id ?? 0, toValue(target).tab ?? ''],
		enabled: () => toValue(options.enabled) ?? true,
		query: async () => readFragments(await wp.requestUrl<unknown>('GET', buildFragmentsUrl(session.urls.admin, session.rest.nonce, toValue(target)))),
		placeholderData: (previous) => previous,
	});

	return {
		/** What was printed in a slot: HTML the server already cut down, or nothing. */
		slot: (name: string): string => query.data.value?.slots[name] ?? '',
		/** Every slot something was printed in. */
		slots: computed(() => query.data.value?.slots ?? {}),
		/** The tabs, or the widgets, plugins added to the region. */
		tabs: computed(() => query.data.value?.tabs ?? []),
		/** Whether the fragments are being fetched. */
		isLoading: query.isLoading,
		/** Read the fragments again. */
		refetch: (): void => void query.refetch(),
	};
}
