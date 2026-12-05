import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';

/**
 * The announcements the plugin shows inside wp-admin. They are a post type
 * (`flexify-dashboard-notices`), so the core REST routes handle them; what makes a notice a notice
 * lives in its meta, registered by `Rest\AdminNotices`.
 */

/** Who a notice is aimed at, as the `roles` meta stores it: a role by slug, or one user by id. */
export interface NoticeAudience {
	type: string;
	value?: string;
	id?: string | number;
}

/** The meta of a notice. */
export interface NoticeMeta {
	notice_type?: string;
	/** Objects, per the meta schema; strings came from an older editor and are read as role slugs. */
	roles?: (NoticeAudience | string)[];
	dismissible?: boolean;
	display?: 'panel' | 'bar';
	seen_by?: number[];
}

/** A notice as `context=edit` returns it. */
export interface Notice {
	id: number;
	title: { rendered: string; raw?: string };
	content: { rendered: string; raw?: string };
	status: string;
	date: string;
	modified: string;
	meta?: NoticeMeta;
}

/** What the editor changes. */
export interface Draft {
	title: string;
	content: string;
	notice_type: string;
	/** Role slugs; none means everyone. */
	roles: string[];
	dismissible: boolean;
	/** Also shown as a bar across the top of every screen. */
	bar: boolean;
	active: boolean;
}

/** The kinds of notice, how each one looks. */
export const NOTICE_TONES = ['info', 'success', 'warning', 'error'] as const;

export type NoticeTone = (typeof NOTICE_TONES)[number];

/** The kinds of notice with their names. */
export function noticeTypes(): { value: NoticeTone; label: string; icon: string; tone: string }[] {
	return [
		{ value: 'info', label: __('Information'), icon: 'info-circle', tone: 'fd:text-ui-info' },
		{ value: 'success', label: __('Success'), icon: 'check-circle', tone: 'fd:text-ui-success' },
		{ value: 'warning', label: __('Warning'), icon: 'alert-triangle', tone: 'fd:text-ui-warning' },
		{ value: 'error', label: __('Error'), icon: 'x-circle', tone: 'fd:text-ui-danger' },
	];
}

/**
 * A kind the editor knows; anything else (an old value, a typo in the database) reads as information.
 *
 * @param value The stored `notice_type`.
 */
export function toneOf(value: string | undefined): NoticeTone {
	return (NOTICE_TONES as readonly string[]).includes(value ?? '') ? (value as NoticeTone) : 'info';
}

/**
 * The role slugs a notice is aimed at. Entries aimed at a single user are kept out: the editor does
 * not offer them, and saving keeps them as they were.
 *
 * @param roles The `roles` meta.
 */
export function roleSlugs(roles: NoticeMeta['roles']): string[] {
	return (roles ?? []).flatMap((rule) => (typeof rule === 'string' ? [rule] : rule.type === 'role' && rule.value ? [rule.value] : []));
}

/** A notice with nothing in it yet. */
export const EMPTY_DRAFT: Draft = { title: '', content: '', notice_type: 'info', roles: [], dismissible: true, bar: false, active: true };

/**
 * What the editor starts from for a saved notice.
 *
 * @param notice The notice, from `context=edit`.
 */
export function draftOf(notice: Notice): Draft {
	return {
		title: notice.title.raw ?? htmlToText(notice.title.rendered),
		content: notice.content.raw ?? notice.content.rendered,
		notice_type: toneOf(notice.meta?.notice_type),
		roles: roleSlugs(notice.meta?.roles),
		dismissible: notice.meta?.dismissible ?? true,
		bar: notice.meta?.display === 'bar',
		active: notice.status === 'publish',
	};
}

/**
 * The body of the save request.
 *
 * The `roles` meta holds objects (`{ type: 'role', value }`), which is what the schema validates and
 * what the notifications panel matches the user against; a list of plain slugs is refused by the
 * REST API. Rules aimed at single users are carried over untouched.
 *
 * @param draft What the editor holds.
 * @param previous The roles meta the notice had, if it was saved before.
 */
export function noticePayload(draft: Draft, previous: NoticeMeta['roles'] = []): Record<string, unknown> {
	const users = (previous ?? []).filter((rule): rule is NoticeAudience => typeof rule !== 'string' && rule.type === 'user');

	return {
		title: draft.title,
		content: draft.content,
		// A paused notice is a draft: it stays in the list and out of everyone's panel.
		status: draft.active ? 'publish' : 'draft',
		meta: {
			notice_type: draft.notice_type,
			roles: [...draft.roles.map((slug) => ({ type: 'role', value: slug, id: '' })), ...users.map((rule) => ({ type: 'user', value: rule.value ?? '', id: String(rule.id ?? '') }))],
			dismissible: draft.dismissible,
			display: draft.bar ? 'bar' : 'panel',
		},
	};
}
