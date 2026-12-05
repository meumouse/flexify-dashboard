/**
 * What other plugins add to a list of wp-admin — columns, their cells and bulk actions — apart from
 * how it is fetched or drawn.
 */

export const LIST_EXTENSIONS_PAGE = 'flexify-dashboard-list-extensions';

/** A list the server knows how to extend (`Rest\ListExtensions::describe`). */
export interface ExtendedList {
	list: 'orders' | 'subscriptions' | 'products' | 'coupons' | 'posts' | 'users' | 'comments' | 'terms' | 'media';
	/** Post type of `posts`, taxonomy of `terms`. */
	type?: string;
}

/** A column a plugin added to the list. */
export interface ExtensionColumn {
	key: string;
	label: string;
}

/** A bulk action a plugin added to the list. */
export interface ExtensionBulkAction {
	id: string;
	label: string;
}

/** A link a plugin added to the actions of a row. */
export interface ExtensionRowAction {
	id: string;
	label: string;
	url: string;
}

/** What the extensions page answers with. */
export interface ListExtensions {
	columns: ExtensionColumn[];
	/** Row id → column key → HTML, already cut down to formatting, links and images by the server. */
	cells: Record<string, Record<string, string>>;
	bulk_actions: ExtensionBulkAction[];
	/** Row id → the links plugins add to its actions. */
	row_actions: Record<string, ExtensionRowAction[]>;
	/** Row id → the labels plugins put next to its title. */
	states: Record<string, string[]>;
}

/** What a list has when no plugin adds anything to it. */
export const NO_EXTENSIONS: ListExtensions = { columns: [], cells: {}, bulk_actions: [], row_actions: {}, states: {} };

/**
 * The address of the extensions page for a list and the rows on screen.
 *
 * It is not REST and cannot be: plugins register their columns and bulk actions from classes they
 * only load in an admin request, and `is_admin()` is false while REST answers.
 *
 * @param adminUrl The site's `wp-admin/` address.
 * @param nonce The REST nonce of the signed-in user.
 * @param target The list.
 * @param ids The rows on screen; none when only acting on the list.
 */
export function buildListExtensionsUrl(adminUrl: string, nonce: string, target: ExtendedList, ids: number[] = []): string {
	const url = new URL(`${adminUrl}admin.php`);

	url.searchParams.set('page', LIST_EXTENSIONS_PAGE);
	url.searchParams.set('_wpnonce', nonce);
	url.searchParams.set('list', target.list);

	if (target.type) {
		url.searchParams.set('type', target.type);
	}

	if (ids.length) {
		url.searchParams.set('ids', ids.join(','));
	}

	return url.toString();
}

/**
 * Check what the extensions page answered. An error page or a login redirect arrives as something
 * that is not the payload, and then the list simply has nothing added: extensions are an addition
 * to it, not a reason to fail it.
 */
export function readListExtensions(body: unknown): ListExtensions {
	const payload = body as Partial<ListExtensions> | null;

	if (!payload || typeof payload !== 'object' || !Array.isArray(payload.columns)) {
		return NO_EXTENSIONS;
	}

	return {
		columns: payload.columns,
		cells: payload.cells ?? {},
		bulk_actions: Array.isArray(payload.bulk_actions) ? payload.bulk_actions : [],
		row_actions: payload.row_actions && !Array.isArray(payload.row_actions) ? payload.row_actions : {},
		states: payload.states && !Array.isArray(payload.states) ? payload.states : {},
	};
}
