import { __, sprintf } from '@/core/i18n';

/**
 * Who a custom menu is for, in the shape the server keeps and in the shape the editor works with.
 *
 * The server (`MenuBuilder::sanitize_settings`) and the shell that picks the menu for a user
 * (`shared/menu/customMenu.ts`) both read `includes` and `excludes` as lists of
 * `{ type: 'role', value }` and `{ type: 'user', id }` entries. The React editor wrote bare user ids
 * and a separate `roles` list instead, which the server dropped on save; this module writes the shape
 * they read, and still reads the old one.
 */

/** One entry of `includes` or `excludes` as stored. */
export interface AudienceEntry {
	type: string;
	id?: number;
	value?: string;
}

/** `meta.menu_settings` of a menu, as stored. */
export interface MenuSettings {
	applies_to_everyone?: boolean;
	includes?: (AudienceEntry | number)[];
	excludes?: (AudienceEntry | number)[];
	/** Written by the React editor, never kept by the server. */
	roles?: string[];
}

/** The audience as the editor shows it. */
export interface Audience {
	everyone: boolean;
	/** Role slugs the menu is for. */
	roles: string[];
	/** Users the menu is also for. */
	includeUsers: number[];
	/** Users left out even when a role brings them in. */
	excludeUsers: number[];
	/** Roles left out; not editable here, kept so a save does not lose them. */
	excludeRoles: string[];
}

const entries = (list: (AudienceEntry | number)[] | undefined): AudienceEntry[] =>
	(list ?? []).map((entry) => (typeof entry === 'number' ? { type: 'user', id: entry } : entry)).filter((entry) => entry && typeof entry === 'object');

const userIds = (list: AudienceEntry[]) => list.filter((entry) => entry.type === 'user' && Number(entry.id) > 0).map((entry) => Number(entry.id));

const roleSlugs = (list: AudienceEntry[]) => list.filter((entry) => entry.type === 'role' && entry.value).map((entry) => String(entry.value));

/**
 * The editor's audience from the stored settings.
 *
 * @param settings `meta.menu_settings`, possibly missing or in the React editor's shape.
 */
export function audienceFromSettings(settings: MenuSettings | null | undefined): Audience {
	const includes = entries(settings?.includes);
	const excludes = entries(settings?.excludes);

	return {
		everyone: Boolean(settings?.applies_to_everyone),
		roles: [...new Set([...roleSlugs(includes), ...(settings?.roles ?? [])])],
		includeUsers: userIds(includes),
		excludeUsers: userIds(excludes),
		excludeRoles: roleSlugs(excludes),
	};
}

/**
 * The settings to store for an audience.
 *
 * @param audience The editor's audience.
 */
export function settingsFromAudience(audience: Audience): { applies_to_everyone: boolean; includes: AudienceEntry[]; excludes: AudienceEntry[] } {
	return {
		applies_to_everyone: audience.everyone,
		includes: [...audience.roles.map((value) => ({ type: 'role', value })), ...audience.includeUsers.map((id) => ({ type: 'user', id }))],
		excludes: [...audience.excludeRoles.map((value) => ({ type: 'role', value })), ...audience.excludeUsers.map((id) => ({ type: 'user', id }))],
	};
}

/**
 * A short sentence saying who a menu is for, for the list of menus.
 *
 * @param settings `meta.menu_settings`.
 */
export function describeAudience(settings: MenuSettings | null | undefined): string {
	const audience = audienceFromSettings(settings);

	if (audience.everyone) {
		return __('Everyone');
	}

	const parts = [
		audience.roles.length ? sprintf(__('%d role(s)'), audience.roles.length) : '',
		audience.includeUsers.length ? sprintf(__('%d person included'), audience.includeUsers.length) : '',
		audience.excludeUsers.length ? sprintf(__('%d person excluded'), audience.excludeUsers.length) : '',
	].filter(Boolean);

	return parts.length ? parts.join(' · ') : __('Nobody yet');
}
