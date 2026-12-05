/**
 * The columns other plugins add to WooCommerce's orders list, apart from how they are fetched or
 * drawn.
 */

export const COLUMNS_PAGE = 'flexify-dashboard-order-columns';

/** A column an extension added to the orders list. */
export interface OrderColumn {
	key: string;
	label: string;
}

/** What the columns page answers with (`WooCommerceOrderColumns`). */
export interface OrderColumns {
	columns: OrderColumn[];
	/** Order id → column key → HTML, already cut down to formatting, links and images by the server. */
	cells: Record<string, Record<string, string>>;
}

/**
 * The address of the columns page for the orders on screen.
 *
 * It is not REST and cannot be: extensions register their columns from classes they only load in an
 * admin request, and `is_admin()` is false while REST answers.
 *
 * @param adminUrl The site's `wp-admin/` address.
 * @param nonce The REST nonce of the signed-in user.
 * @param ids The orders on screen.
 */
export function buildOrderColumnsUrl(adminUrl: string, nonce: string, ids: number[]): string {
	const url = new URL(`${adminUrl}admin.php`);

	url.searchParams.set('page', COLUMNS_PAGE);
	url.searchParams.set('_wpnonce', nonce);
	url.searchParams.set('ids', ids.join(','));

	return url.toString();
}

/**
 * Check what the columns page answered. An error page or a login redirect arrives as something that
 * is not the payload, and then the list simply has no extension columns: they are an addition to it,
 * not a reason to fail it.
 */
export function readOrderColumns(body: unknown): OrderColumns {
	const payload = body as Partial<OrderColumns> | null;

	if (!payload || typeof payload !== 'object' || !Array.isArray(payload.columns)) {
		return { columns: [], cells: {} };
	}

	return { columns: payload.columns, cells: payload.cells ?? {} };
}
