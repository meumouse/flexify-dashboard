import { useQuery } from '@pinia/colada';
import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { regionOptions } from '@/shared/woo/shipping';
import type { Continent, Country, ShippingLocation, ShippingMethodType, ShippingZone, ShippingZoneMethod } from '@/shared/woo/shipping';
import { useWooApi } from '../../api';

/** Cache keys of the shipping screens, under `['woo', 'shipping']`. */
export const shippingKeys = {
	root: ['woo', 'shipping'],
	zones: ['woo', 'shipping', 'zones'],
	zone: (id: number) => ['woo', 'shipping', 'zone', id],
	locations: (id: number) => ['woo', 'shipping', 'locations', id],
	methods: (id: number) => ['woo', 'shipping', 'methods', id],
	types: ['woo', 'shipping', 'types'],
	continents: ['woo', 'continents'],
	countries: ['woo', 'countries'],
	classes: ['woo', 'shipping-classes'],
};

/** Every zone, in the order WooCommerce matches them (zone 0, "everywhere else", comes last). */
export function useZones() {
	const { wc } = useWooApi();

	return useQuery<ShippingZone[]>({
		key: shippingKeys.zones,
		query: async () => {
			const zones = await wc.request<ShippingZone[]>('GET', 'shipping/zones');

			return [...zones].sort((a, b) => (a.id === 0 ? 1 : b.id === 0 ? -1 : a.order - b.order || a.id - b.id));
		},
	});
}

export function useZone(id: MaybeRefOrGetter<number>, enabled: MaybeRefOrGetter<boolean> = true) {
	const { wc } = useWooApi();

	return useQuery<ShippingZone>({ key: () => shippingKeys.zone(toValue(id)), query: () => wc.request('GET', `shipping/zones/${toValue(id)}`), enabled: () => toValue(enabled) });
}

export function useZoneLocations(id: MaybeRefOrGetter<number>, enabled: MaybeRefOrGetter<boolean> = true) {
	const { wc } = useWooApi();

	return useQuery<ShippingLocation[]>({
		key: () => shippingKeys.locations(toValue(id)),
		query: () => wc.request('GET', `shipping/zones/${toValue(id)}/locations`),
		enabled: () => toValue(enabled),
	});
}

export function useZoneMethods(id: MaybeRefOrGetter<number>, enabled: MaybeRefOrGetter<boolean> = true) {
	const { wc } = useWooApi();

	return useQuery<ShippingZoneMethod[]>({
		key: () => shippingKeys.methods(toValue(id)),
		query: async () => {
			const methods = await wc.request<ShippingZoneMethod[]>('GET', `shipping/zones/${toValue(id)}/methods`);

			return [...methods].sort((a, b) => a.order - b.order);
		},
		enabled: () => toValue(enabled),
	});
}

/** The kinds of shipping method the store can add (flat rate, free shipping, extensions' carriers). */
export function useMethodTypes() {
	const { wc } = useWooApi();

	return useQuery<ShippingMethodType[]>({ key: shippingKeys.types, query: () => wc.request('GET', 'shipping_methods'), staleTime: Infinity });
}

/** Continents with their countries and states, for the region picker. They do not change during a visit. */
export function useContinents() {
	const { wc } = useWooApi();

	return useQuery<Continent[]>({ key: shippingKeys.continents, query: () => wc.request('GET', 'data/continents'), staleTime: Infinity });
}

/** Countries with their states, by their own names. They do not change during a visit. */
export function useCountries() {
	const { wc } = useWooApi();

	return useQuery<Country[]>({ key: shippingKeys.countries, query: () => wc.request('GET', 'data/countries'), staleTime: Infinity });
}

/** The region picker's options: continents, countries and states. */
export function useRegionOptions() {
	const continents = useContinents();
	const countries = useCountries();

	return computed(() => regionOptions(continents.data.value ?? [], countries.data.value ?? []));
}
