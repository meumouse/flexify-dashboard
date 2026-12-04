import type { OrderStatusOption } from '@/shared/woo/types';

/**
 * Which statuses the orders board shows as columns, and what a drop means.
 *
 * The board is for orders that still move: waiting for payment, being prepared, on hold, done,
 * and whatever step another plugin registered (shipped, awaiting pickup…). Cancelled, refunded
 * and failed orders are where an order stops, and a column of each would grow forever beside
 * the ones that matter; a checkout draft is not an order yet.
 */

export const OFF_BOARD_STATUSES = ['cancelled', 'refunded', 'failed', 'checkout-draft', 'trash'];

/** The columns, in the order the store registers its statuses. */
export const boardColumns = (statuses: OrderStatusOption[]): OrderStatusOption[] => statuses.filter((status) => !OFF_BOARD_STATUSES.includes(status.value));

/** The status an order should change to when dropped on a column, or null when nothing changes. */
export const statusAfterDrop = (current: string, target: string): string | null => (current === target || OFF_BOARD_STATUSES.includes(target) ? null : target);
