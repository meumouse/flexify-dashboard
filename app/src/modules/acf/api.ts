import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { refreshQueries } from '@/core/queries';
import { useSessionStore } from '@/stores/session';
import type { AcfChoices, AcfContext, AcfForm, AcfObject, AcfValues } from './types';

/**
 * The fields Advanced Custom Fields adds to an object, through `flexify-dashboard/v1/acf/*`.
 */

/** Main files of the editions of ACF, as the site lists its active plugins. */
const PLUGIN_FILES = ['advanced-custom-fields/acf.php', 'advanced-custom-fields-pro/acf.php', 'secure-custom-fields/secure-custom-fields.php'];

/** Whether ACF is active on the site: without it nothing here is asked for or drawn. */
export function useAcfActive(): boolean {
	const session = useSessionStore();

	return PLUGIN_FILES.some((file) => session.isPluginActive(file));
}

/** What the routes take to name an object. */
export interface AcfTarget {
	object: AcfObject;
	/** Id of the object; 0 for one being created. */
	id: number;
	context?: AcfContext;
}

/**
 * Query string of a target. The context is an object, which the REST API reads from
 * `context[key]=value` and `context[key][sub][]=value`.
 */
export function targetQuery(target: AcfTarget): string {
	const search = new URLSearchParams({ object: target.object, id: String(target.id) });

	for (const [key, value] of Object.entries(target.context ?? {})) {
		if (value === undefined || value === null || value === '') {
			continue;
		}

		if (typeof value !== 'object') {
			search.append(`context[${key}]`, String(value));
			continue;
		}

		for (const [sub, list] of Object.entries(value as Record<string, number[]>)) {
			// An empty list is said too: left out, the server would look at the terms stored for
			// the post, and a group would stay after its category was unticked.
			if (!list.length) {
				search.append(`context[${key}][${sub}]`, '');
			}

			list.forEach((item) => search.append(`context[${key}][${sub}][]`, String(item)));
		}
	}

	return search.toString();
}

/**
 * The form of an object: its field groups, their fields and what is stored.
 *
 * Asked only with ACF active. The key carries the context, so a draft whose category or status
 * changed asks again and the groups follow its location rules.
 *
 * @param target The object, or `null` while there is none to ask about.
 */
export function useAcfForm(target: MaybeRefOrGetter<AcfTarget | null>) {
	const { panel } = useApi();
	const active = useAcfActive();
	const current = computed(() => toValue(target));

	return useQuery({
		key: () => ['acf', current.value?.object ?? '', current.value?.id ?? 0, targetQuery(current.value ?? { object: 'post', id: 0 })] as never,
		enabled: () => active && current.value !== null,
		// A draft whose category changed asks again: until the answer comes the form stays as it
		// was, instead of emptying and filling again. Never the form of another object.
		placeholderData: (previous: AcfForm | undefined) => (previous && previous.object === current.value?.object && previous.id === current.value?.id ? previous : undefined),
		query: ({ signal }) => panel.request<AcfForm>('GET', `acf/form?${targetQuery(current.value as AcfTarget)}`, undefined, { signal }),
	});
}

/**
 * One page of what a field that points at something else can point at, searched on the server
 * with the field's own settings and the site's filters.
 *
 * @param target The object the form is about.
 * @param field Key of the field.
 * @param search What was typed; empty for the first choices.
 * @param enabled Asked only while the control shows its list.
 */
export function useAcfChoices(target: MaybeRefOrGetter<AcfTarget | null>, field: MaybeRefOrGetter<string>, search: MaybeRefOrGetter<string>, enabled: () => boolean) {
	const { panel } = useApi();
	const current = computed(() => toValue(target));

	return useQuery({
		key: () => ['acf-choices', current.value?.object ?? '', current.value?.id ?? 0, targetQuery(current.value ?? { object: 'post', id: 0 }), toValue(field), toValue(search)] as never,
		enabled: () => current.value !== null && enabled(),
		staleTime: 30_000,
		query: ({ signal }) =>
			panel.request<AcfChoices>('GET', `acf/choices?${targetQuery(current.value as AcfTarget)}&${new URLSearchParams({ field: toValue(field), search: toValue(search) })}`, undefined, { signal }),
	});
}

/**
 * Check values without storing them: a screen calls it before it saves the object, so the object
 * is not saved while one of its fields is wrong. A refusal carries one message per field key
 * (`ApiError.fields`).
 */
export function useValidateAcf() {
	const { panel } = useApi();

	return useMutation({
		mutation: ({ target, values }: { target: AcfTarget; values: AcfValues }) => panel.request<{ valid: true }>('POST', 'acf/validate', { ...target, values }),
	});
}

/**
 * Check and store the values of an object, and read its form again. A refusal carries one message
 * per field key (`ApiError.fields`), which the form shows under each control, so nothing is
 * toasted here.
 */
export function useSaveAcf() {
	const { panel } = useApi();
	const cache = useQueryCache();

	return useMutation({
		mutation: ({ target, values }: { target: AcfTarget; values: AcfValues }) => panel.request<AcfForm>('POST', 'acf/values', { ...target, values }),
		onSuccess: (_form, { target }) => refreshQueries(cache, ['acf', target.object, target.id]),
	});
}
