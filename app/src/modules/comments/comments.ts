import { __ } from '@/core/i18n';
import { htmlToText } from '@/core/html';
import type { BadgeTone } from '@/ui/Badge.vue';

/**
 * What a comment is to this screen, apart from how it is fetched or drawn.
 */

/** The statuses a comment reports in a response (`wp/v2/comments`). */
export type CommentStatus = 'approved' | 'hold' | 'spam' | 'trash';

/** The moderation tabs, in the order the screen shows them. */
export const STATUSES: CommentStatus[] = ['approved', 'hold', 'spam', 'trash'];

/** A comment as `wp/v2/comments?context=edit&_embed=up` returns it. */
export interface Comment {
	id: number;
	author_name: string;
	author_email: string;
	author_url: string;
	author_ip: string;
	author_avatar_urls?: Record<string, string>;
	content: { rendered: string; raw?: string };
	date: string;
	status: CommentStatus | string;
	post: number;
	parent: number;
	link: string;
	type: string;
	_embedded?: { up?: { id: number; title?: { rendered?: string }; link?: string }[] };
}

/** The filters of the list, as the address bar keeps them (a type, so it fits `FilterValues`). */
export type CommentsParams = {
	status: string;
	search: string;
	page: number;
	per_page: number;
	orderby: string;
	order: string;
};

export const LIST_DEFAULTS: CommentsParams = { status: 'all', search: '', page: 1, per_page: 30, orderby: 'date', order: 'desc' };

/** WordPress calls a comment awaiting moderation "hold" when writing and "pending" when reading. */
export function statusLabels(): Record<string, string> {
	return { approved: __('Approved'), hold: __('Pending'), spam: __('Spam'), trash: __('Trash') };
}

export const STATUS_TONES: Record<string, BadgeTone> = { approved: 'success', hold: 'warning', spam: 'danger', trash: 'neutral' };

/**
 * The `status` a list request asks for.
 *
 * A response says `approved`, but the query is handed to `WP_Comment_Query` as it is, where only
 * `approve` means approved: asking for `approved` matches no comment at all. The "All" tab is what
 * wp-admin calls all — approved and pending — and not the REST default, which is approved only.
 *
 * @param status A tab: `all` or one of STATUSES.
 */
export function queryStatus(status: string): string {
	return status === 'approved' ? 'approve' : status;
}

/** The post a comment was left on, from what it brought along (`_embed=up`). */
export function postOf(comment: Comment): { id: number; title?: { rendered?: string }; link?: string } | undefined {
	return comment._embedded?.up?.[0];
}

/** The title of the post a comment was left on, as text. */
export function postTitleOf(comment: Comment): string {
	return htmlToText(postOf(comment)?.title?.rendered ?? '') || __('(No title)');
}

/** The comment's words as text, for a line in the list. */
export function excerptOf(comment: Comment): string {
	return htmlToText(comment.content?.rendered ?? '');
}

/** The editable fields of a comment. */
export interface CommentDraft {
	author_name: string;
	author_email: string;
	author_url: string;
	content: string;
	status: string;
}

/**
 * The form of a comment. `raw` is what was written; `rendered` is what the site made of it, the only
 * thing there is without the edit context.
 */
export function draftOf(comment: Comment): CommentDraft {
	return {
		author_name: comment.author_name,
		author_email: comment.author_email,
		author_url: comment.author_url,
		content: comment.content.raw ?? htmlToText(comment.content.rendered),
		status: comment.status,
	};
}

/**
 * Only the fields that changed: a save that sends the rest back unchanged can still trip a filter on
 * the server (a spam check on the email) for nothing.
 */
export function changedFields(draft: CommentDraft, original: CommentDraft): Partial<CommentDraft> {
	return Object.fromEntries((Object.keys(draft) as (keyof CommentDraft)[]).filter((key) => draft[key] !== original[key]).map((key) => [key, draft[key]]));
}
