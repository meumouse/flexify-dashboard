import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { __ } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import { useToasts } from '@/composables/useToasts';
import type { FormFieldShape } from './profileFields';

/**
 * A user's billing and shipping addresses, through `flexify-dashboard/v1/users/{id}/addresses`.
 *
 * The fields are the ones WooCommerce answers for the address's country, so what an extension adds
 * to the checkout (a tax id, a house number, a neighbourhood) is here with the rest.
 */

/** Which address of the user. */
export type AddressType = 'billing' | 'shipping';

/** A field of an address, with the saved value. */
export interface AddressField extends FormFieldShape {
	value: string;
	/** Changing it changes which fields the address has: the country. */
	reload: boolean;
}

/** One address as a form. */
export interface UserAddress {
	type: AddressType;
	/** The country the fields are for. */
	country: string;
	fields: AddressField[];
}

/**
 * The addresses the store keeps for a user: billing, and shipping where the store ships.
 *
 * The key sits under the user's own, so a save of anything about the user reads them again.
 *
 * @param id The user, or `null` while there is none.
 * @param enabled Whether to ask at all: the route exists with WooCommerce only.
 */
export function useUserAddresses(id: MaybeRefOrGetter<number | null>, enabled: MaybeRefOrGetter<boolean>) {
	const { panel } = useApi();

	return useQuery({
		key: () => ['user', toValue(id), 'addresses'] as never,
		enabled: () => Boolean(toValue(id)) && toValue(enabled),
		query: ({ signal }) => panel.request<UserAddress[]>('GET', `users/${toValue(id)}/addresses`, undefined, { signal }),
	});
}

/** The fields an address has in another country, with the values already saved. */
export function useAddressFields() {
	const { panel } = useApi();

	return (id: number, type: AddressType, country: string) => panel.request<UserAddress>('GET', `users/${id}/addresses/${type}?country=${encodeURIComponent(country)}`);
}

/**
 * Save one address. A refusal carries one message per field (`ApiError.fields`), which the form
 * shows under each control, so it is not toasted here.
 */
export function useSaveUserAddress() {
	const { panel } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	return useMutation({
		mutation: ({ id, type, values }: { id: number; type: AddressType; values: Record<string, string | boolean> }) => panel.request<UserAddress>('POST', `users/${id}/addresses/${type}`, values),
		onSuccess: () => {
			toasts.success(__('Address updated'));
			// The billing address counts for how complete the profile is.
			refreshQueries(cache, ['user']);
		},
	});
}
