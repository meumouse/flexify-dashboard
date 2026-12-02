/**
 * Payment providers as WooCommerce 11 orders them (`wc-admin/settings/payments/providers`): gateways
 * of installed plugins, the offline methods inside their group, and suggestions of extensions to
 * install, all in one order map. The panel lists the first two and moves them within their kind.
 */

export interface PaymentProvider {
	id: string;
	_type: 'gateway' | 'offline_pm' | 'offline_pms_group' | 'suggestion' | string;
	_order: number;
	title: string;
	description: string;
	icon?: string;
	state?: { enabled?: boolean; needs_setup?: boolean; test_mode?: boolean };
}

/** The kinds the panel lists, and the order a provider is moved within. */
export const LISTED_TYPES = ['gateway', 'offline_pm'];

/** Every provider in one list, in WooCommerce's order. */
export function orderedProviders(providers: PaymentProvider[], offline: PaymentProvider[]): PaymentProvider[] {
	return [...providers, ...offline].sort((a, b) => a._order - b._order);
}

/**
 * The order map that moves a provider one place up or down among those of its kind, every other
 * entry keeping its slot. `null` when it is already at that end.
 *
 * @param all Every provider, in order (`orderedProviders`).
 * @param id The provider to move.
 * @param step -1 up, 1 down.
 */
export function moveProvider(all: PaymentProvider[], id: string, step: -1 | 1): Record<string, number> | null {
	const index = all.findIndex((provider) => provider.id === id);

	if (index < 0) {
		return null;
	}

	const kind = all[index]._type;
	let other = index + step;

	while (other >= 0 && other < all.length && all[other]._type !== kind) {
		other += step;
	}

	if (other < 0 || other >= all.length) {
		return null;
	}

	const ids = all.map((provider) => provider.id);

	[ids[index], ids[other]] = [ids[other], ids[index]];

	return Object.fromEntries(ids.map((providerId, position) => [providerId, position]));
}
