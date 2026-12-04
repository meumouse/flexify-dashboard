import { computed, type MaybeRefOrGetter } from 'vue';
import { useCardQuery, useRange } from './shared';

/**
 * The store figures the e-commerce cards share: one request to
 * `flexify-dashboard/v1/woocommerce-dashboard` per period, which every store card reads from the cache.
 */

export type StoreMetrics = {
	revenue?: { gross: number; net: number; chart_data?: { interval: 'day' | 'week' | 'month'; labels: string[]; datasets: { label: string; data: number[] }[] } };
	top_products?: { product_id: number; name: string; quantity: number; revenue: number; image?: string; edit_url?: string }[];
	recent_orders?: {
		id: number;
		number: string;
		customer_name: string;
		total: number;
		status: { slug: string; label: string };
		created_at: string | null;
		edit_url?: string;
		/** The order's first product, which stands for it in the list. */
		product?: { id: number; name: string; image: string; category: string };
		category?: string;
		/** Units across every line of the order. */
		items?: number;
	}[];
	average_ticket?: number;
	orders_received?: number;
	customers?: { total: number; previous_total: number; change_percentage: number; trend: string };
	/** Percentage change against the period of the same length just before. */
	comparison?: { revenue: number; orders: number; average_ticket: number };
	/** Orders and revenue by the kind of source they came from, largest first. */
	channels?: { key: string; label: string; orders: number; revenue: number }[];
	/** The calendar month to date, against the target set in the settings (0 when none). */
	month?: { target: number; revenue: number; today: number; previous: number };
	currency?: string;
};

export function useStoreMetrics(dateRange: MaybeRefOrGetter<[Date, Date] | undefined>) {
	const range = useRange(dateRange);
	const query = useCardQuery<{ woocommerce_active: boolean; metrics: StoreMetrics }>(
		() => ['woo', range.value.fromIso, range.value.toIso],
		'flexify-dashboard/v1/woocommerce-dashboard',
		() => ({ date_from: range.value.fromIso, date_to: range.value.toIso }),
	);

	return {
		metrics: computed<StoreMetrics>(() => query.data.value?.metrics ?? {}),
		active: computed(() => query.data.value?.woocommerce_active !== false),
		loading: query.isLoading,
		error: query.error,
		currency: computed(() => query.data.value?.metrics?.currency ?? 'BRL'),
	};
}

/** A sum short enough for a third of a card: "R$ 60 mil", with the exact figure kept for a title. */
export const compactMoney = (value: number, currency: string): string =>
	new Intl.NumberFormat(document.documentElement.lang || undefined, { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 }).format(value);

/** How far along the target the month is, in percent (never negative; over 100 when beaten). */
export const targetProgress = (value: number, target: number): number => (target > 0 ? Math.max(0, (value / target) * 100) : 0);

/** Badge tones of the order statuses. */
export const STATUS_TONES: Record<string, 'success' | 'info' | 'warning' | 'danger' | 'neutral'> = {
	completed: 'success',
	processing: 'info',
	'on-hold': 'warning',
	pending: 'warning',
	cancelled: 'danger',
	failed: 'danger',
	refunded: 'neutral',
};
