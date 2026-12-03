import { useSessionStore } from '@/stores/session';
import type { BadgeTone } from '@/ui/Badge.vue';
import type { DropdownItem } from '@/ui/Dropdown.vue';
import type { Order } from '@/shared/woo/types';
import { toneOf, useWooStore } from '../store';
import { classicOrderUrl, orderPrice } from './orderFormat';

/** The order helpers that need the store data, bound to this page. */
export function useOrderHelpers() {
	const woo = useWooStore();
	const session = useSessionStore();

	return {
		/** Money of an order, in its own currency symbol. */
		price: (value: string | number | null | undefined, order?: Order | null): string => orderPrice(value, order, woo.currency),
		/** The order in the classic WooCommerce screen. */
		classicUrl: (id: number): string => classicOrderUrl(id, woo.data, session.urls.admin),
		/** Statuses an order can be moved to (as menu items keyed by slug, with the dot of the status color), the current one left out. */
		statusItems: (current?: string): DropdownItem[] =>
			woo.data.order_statuses
				.filter((status) => !['checkout-draft', 'trash'].includes(status.value) && status.value !== current)
				.map((status) => ({ id: status.value, label: status.label, tone: toneOf(status.color) })),
		/** Label of a status. */
		statusLabel: (slug: string): string => woo.orderStatus(slug).label,
		/** Badge tone of a status. */
		statusTone: (slug: string): BadgeTone => toneOf(woo.orderStatus(slug).color),
	};
}
