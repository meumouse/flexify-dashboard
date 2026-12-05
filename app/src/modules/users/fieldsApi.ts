import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import { useToasts } from '@/composables/useToasts';
import type { ProfileField, UserFields } from './profileFields';

/**
 * The profile fields of the site and one user's values, through `flexify-dashboard/v1`.
 */

/**
 * A user's fields with their values, and how complete their profile is.
 *
 * The key sits under the user's own (`['user', id]`), so whatever saves the user (their name counts
 * for the completion) reads this again too.
 *
 * @param id The user, or `null` while there is none.
 */
export function useUserFields(id: MaybeRefOrGetter<number | null>) {
	const { panel } = useApi();

	return useQuery({
		key: () => ['user', toValue(id), 'fields'] as never,
		enabled: () => Boolean(toValue(id)),
		query: ({ signal }) => panel.request<UserFields>('GET', `users/${toValue(id)}/fields`, undefined, { signal }),
	});
}

/**
 * Save a user's values. A refusal carries one message per field (`ApiError.fields`), which the form
 * shows under each control, so it is not toasted here.
 */
export function useSaveUserFields() {
	const { panel } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	return useMutation({
		mutation: ({ id, values }: { id: number; values: Record<string, string | boolean> }) => panel.request<UserFields>('POST', `users/${id}/fields`, values),
		onSuccess: () => {
			toasts.success(__('User updated'));
			refreshQueries(cache, ['user']);
		},
	});
}

/** The fields the site defines, in order. */
export function useFieldDefinitions() {
	const { panel } = useApi();

	return useQuery({
		key: ['user-fields'],
		query: async ({ signal }) => (await panel.request<{ fields: ProfileField[] }>('GET', 'user-fields', undefined, { signal })).fields,
	});
}

/** Replace the fields the site defines. Every user's form follows, so those are read again. */
export function useSaveFieldDefinitions() {
	const { panel } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	return useMutation({
		mutation: ({ fields }: { fields: ProfileField[]; message: string }) => panel.request<{ fields: ProfileField[] }>('PUT', 'user-fields', { fields }),
		onSuccess: (_result, { message }) => {
			toasts.success(message);
			refreshQueries(cache, ['user-fields']);
			refreshQueries(cache, ['user']);
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});
}
