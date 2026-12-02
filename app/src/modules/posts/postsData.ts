import { ApiError } from '@/core/api/client';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import type { PostColumn, PostRow, PostsFilters, PostsPayload, PostsQuery } from './types';

/**
 * The arithmetic of the posts list, apart from how it is fetched or drawn.
 */

export const DATA_PAGE = 'flexify-dashboard-posts-data';

/**
 * Filters when the address bar has none. Pages read best as a tree in title order; everything else
 * newest first.
 *
 * @param hierarchical Whether the post type has parents and children.
 */
export function defaultFilters(hierarchical: boolean): PostsFilters {
	return {
		view: 'all',
		search: '',
		page: 1,
		per_page: 20,
		orderby: hierarchical ? 'title' : 'date',
		order: hierarchical ? 'ASC' : 'DESC',
		categories: '',
		start_date: '',
		end_date: '',
	};
}

/** The request the filters describe. */
export function toQuery(postType: string, filters: PostsFilters): PostsQuery {
	return {
		post_type: postType,
		search: filters.search,
		page: filters.page,
		per_page: filters.per_page,
		orderby: filters.orderby,
		order: filters.order === 'ASC' ? 'ASC' : 'DESC',
		view: filters.view,
		categories: filters.categories.split(',').filter(Boolean).map(Number),
		start_date: filters.start_date,
		end_date: filters.end_date,
	};
}

/**
 * What a view narrows the list to.
 *
 * WordPress builds the same arguments on its side, and the data page accepts them; working them out
 * here means the first request already knows what `?view=pending` asks for, instead of waiting for a
 * list it would then throw away.
 */
export function viewParams(view: string, userId: number): Record<string, string> {
	if (view === 'mine') {
		return { author: String(userId) };
	}

	return { post_status: view === 'all' ? 'any' : view };
}

/**
 * The address of the data page for a query.
 *
 * It is not REST and cannot be: the columns, views and row actions are whatever the site's plugins
 * added to the list table, and those are only registered in an admin request (WooCommerce loads the
 * class that adds the product columns behind `is_admin()`, false while REST answers).
 */
export function buildPostsUrl(adminUrl: string, nonce: string, query: PostsQuery, userId: number): string {
	const url = new URL(`${adminUrl}admin.php`);

	url.searchParams.set('page', DATA_PAGE);
	url.searchParams.set('_wpnonce', nonce);
	url.searchParams.set('post_type', query.post_type);
	url.searchParams.set('per_page', String(query.per_page));
	url.searchParams.set('paged', String(query.page));
	url.searchParams.set('orderby', query.orderby);
	url.searchParams.set('order', query.order);
	url.searchParams.set('s', query.search);
	url.searchParams.set('categories', query.categories.join(','));

	if (query.start_date && query.end_date) {
		url.searchParams.set('start_date', query.start_date);
		url.searchParams.set('end_date', query.end_date);
	}

	Object.entries(viewParams(query.view, userId)).forEach(([key, value]) => url.searchParams.set(key, value));

	return url.toString();
}

/**
 * Check what the data page answered. An error page, a login redirect or a PHP notice all arrive as
 * something that is not the payload, and the client hands them over as `null`.
 */
export function readPostsPayload(body: unknown): PostsPayload {
	if (!body || typeof body !== 'object' || !Array.isArray((body as PostsPayload).items)) {
		throw new ApiError(__('The posts list could not be read. Reload the page and try again.'), 'invalid_payload', 0);
	}

	return body as PostsPayload;
}

/** Pages carry their children with them; the table needs one list in the order it shows them. */
export function flattenPosts(posts: PostRow[], expanded: number[], expandAll: boolean): PostRow[] {
	return posts.flatMap((post) => {
		const children = expandAll || expanded.includes(post.id) ? flattenPosts(post.children ?? [], expanded, expandAll) : [];

		return [post, ...children];
	});
}

/** Every descendant, not just the immediate ones. */
export function countChildren(post: PostRow): number {
	return (post.children ?? []).reduce((total, child) => total + 1 + countChildren(child), 0);
}

/** A stored column preference: which key, and whether it shows. */
export type StoredColumn = { key: string; active: boolean };

/**
 * Apply the stored order and visibility over the columns the server sent. The site decides which
 * columns exist (a plugin can add one at any time): keys that are gone are dropped, and new ones
 * arrive with the server's visibility, at the end.
 */
export function applyStoredColumns(columns: PostColumn[], stored: StoredColumn[]): PostColumn[] {
	const position = new Map(stored.map((item, index) => [item.key, index]));
	const active = new Map(stored.map((item) => [item.key, item.active]));

	return [...columns]
		.map((column) => ({ ...column, active: active.get(column.key) ?? column.active }))
		.sort((left, right) => (position.get(left.key) ?? Number.MAX_SAFE_INTEGER) - (position.get(right.key) ?? Number.MAX_SAFE_INTEGER));
}

/** A column label can be markup (the comments column is an icon); its key reads better then. */
export function columnLabel(column: PostColumn): string {
	return column.label.includes('<') ? column.key : htmlToText(column.label);
}

/** The title of a row as text. */
export function titleOf(post: PostRow): string {
	return htmlToText(post.title?.value ?? '') || __('(No title)');
}

/** The new-item screen of a post type. */
export function newPostUrl(adminUrl: string, postType: string): string {
	return `${adminUrl}post-new.php${postType === 'post' ? '' : `?post_type=${encodeURIComponent(postType)}`}`;
}
