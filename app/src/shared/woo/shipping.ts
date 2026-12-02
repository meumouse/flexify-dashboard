import type { ApiSetting } from './settings';

/**
 * Shipping zones as `wc/v3` describes them, and the conversions the zone screen needs: regions to and
 * from the picker and a one-line summary of a zone's regions. A method's settings go through
 * `apiSettingsSchema()` (settings.ts), like a payment gateway's.
 */

export interface ShippingZone {
	id: number;
	name: string;
	order: number;
}

export type ShippingLocationType = 'postcode' | 'state' | 'country' | 'continent';

export interface ShippingLocation {
	code: string;
	type: ShippingLocationType;
}

/** A setting of a shipping method instance, as `shipping/zones/{id}/methods` lists it. */
export type MethodSetting = ApiSetting;

export interface ShippingZoneMethod {
	id: number;
	instance_id: number;
	title: string;
	order: number;
	enabled: boolean;
	method_id: string;
	method_title: string;
	method_description?: string;
	settings: Record<string, MethodSetting>;
}

export interface ShippingMethodType {
	id: string;
	title: string;
	description: string;
}

export interface Continent {
	code: string;
	name: string;
	countries: { code: string }[];
}

export interface RegionOption {
	value: string;
	label: string;
}

/** Zone 0: WooCommerce's "everywhere else", which has methods but no name or regions of its own. */
export const REST_OF_WORLD = 0;

/** A country as `data/countries` lists it. */
export interface Country {
	code: string;
	name: string;
	states: { code: string; name: string }[];
}

/**
 * Every region a zone can cover, as picker options: continents, countries, and states written
 * "Country — State". The value carries the type (`state:BR:PR`), since the same code can mean a
 * continent and a country.
 *
 * Country names come from `data/countries`: `data/continents` merges each country's locale data
 * over it, and the locale's `name` (the currency, "Brazilian real") replaces the country's.
 */
export function regionOptions(continents: Continent[], countries: Country[]): RegionOption[] {
	const byCode = new Map(countries.map((country) => [country.code, country]));
	const options: RegionOption[] = [];

	for (const continent of continents) {
		options.push({ value: `continent:${continent.code}`, label: continent.name });

		for (const { code } of continent.countries) {
			const country = byCode.get(code);

			if (!country) {
				continue;
			}

			options.push({ value: `country:${code}`, label: country.name });

			for (const state of country.states) {
				options.push({ value: `state:${code}:${state.code}`, label: `${country.name} — ${state.name}` });
			}
		}
	}

	return options;
}

/** A zone's locations as the picker holds them: regions, and postcodes one per line. */
export function locationsToPicker(locations: ShippingLocation[]): { regions: string[]; postcodes: string } {
	return {
		regions: locations.filter((location) => location.type !== 'postcode').map((location) => `${location.type}:${location.code}`),
		postcodes: locations
			.filter((location) => location.type === 'postcode')
			.map((location) => location.code)
			.join('\n'),
	};
}

/** The picker back to the locations `wc/v3` stores; blank postcode lines are dropped. */
export function pickerToLocations(regions: string[], postcodes: string): ShippingLocation[] {
	const fromRegions = regions.map((value) => {
		const [type, ...code] = value.split(':');

		return { type: type as ShippingLocationType, code: code.join(':') };
	});

	const fromPostcodes = postcodes
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter(Boolean)
		.map((code) => ({ type: 'postcode' as const, code }));

	return [...fromRegions, ...fromPostcodes];
}

/**
 * A zone's regions in a line: the first few by name, then how many more.
 *
 * @param locations The zone's locations.
 * @param labels Region value → name (from `regionOptions`).
 * @param more Text for the rest, given the count: `(n) => "and 3 more"`.
 * @param max How many to name.
 */
export function regionSummary(locations: ShippingLocation[], labels: Map<string, string>, more: (count: number) => string, max = 3): string {
	const names = locations.map((location) => (location.type === 'postcode' ? location.code : (labels.get(`${location.type}:${location.code}`) ?? location.code)));

	if (names.length <= max) {
		return names.join(', ');
	}

	return `${names.slice(0, max).join(', ')} ${more(names.length - max)}`;
}
