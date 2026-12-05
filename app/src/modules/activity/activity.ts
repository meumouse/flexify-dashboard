/**
 * How an entry of the activity log reads: its icon and tone, what it is about and who did it.
 * Shared by the activity log and the user's page.
 */

/** Who did something, as the log returns them. */
export interface ActivityUser {
	id: number;
	name?: string;
	display_name?: string;
	avatar?: string;
	email?: string;
}

/** An entry of `flexify-dashboard/v1/activity-log`. */
export interface Activity {
	id: number;
	user_id: number;
	user?: ActivityUser;
	action: string;
	object_type: string;
	object_id?: number;
	object_name?: string;
	ip_address?: string;
	user_agent?: string;
	/** MySQL datetime in the site's time zone. */
	created_at: string;
	metadata?: Record<string, unknown>;
	old_value?: Record<string, unknown>;
	new_value?: Record<string, unknown>;
}

/** The counts behind the filters: which actions, object types and people the log holds. */
export interface ActivityStats {
	total: number;
	actions: { action: string; count: number }[];
	object_types: { object_type: string; count: number }[];
	top_users: { user_id: number; count: number; user?: ActivityUser }[];
}

/** Icon and text tone of an action. */
export interface ActionLook {
	icon: string;
	tone: string;
}

const LOOKS: Record<string, ActionLook> = {
	created: { icon: 'plus-circle', tone: 'fd:text-ui-success' },
	updated: { icon: 'edit', tone: 'fd:text-ui-primary' },
	deleted: { icon: 'trash', tone: 'fd:text-ui-danger' },
	trashed: { icon: 'trash', tone: 'fd:text-ui-warning' },
	restored: { icon: 'undo', tone: 'fd:text-ui-success' },
	login: { icon: 'arrow-in-right-square-half', tone: 'fd:text-ui-success' },
	logout: { icon: 'arrow-out-right-square-half', tone: 'fd:text-ui-muted' },
	failed_login: { icon: 'lock', tone: 'fd:text-ui-danger' },
	activated: { icon: 'toggle-right', tone: 'fd:text-ui-success' },
	deactivated: { icon: 'toggle-left', tone: 'fd:text-ui-muted' },
};

/**
 * The icon and tone of an action; an action the log learns later (a plugin's own) gets a neutral one.
 *
 * @param action e.g. `updated`.
 */
export function lookOf(action: string): ActionLook {
	return LOOKS[action] ?? { icon: 'history', tone: 'fd:text-ui-muted' };
}

/**
 * What an entry is about, in the words the log kept: the object's name, a title in its metadata or
 * in the new value, or its type and id.
 *
 * @param activity The entry.
 */
export function subjectOf(activity: Pick<Activity, 'object_name' | 'metadata' | 'new_value' | 'object_id' | 'object_type'>): string {
	const title = (value: unknown) => (typeof value === 'string' && value ? value : '');

	return (
		activity.object_name ||
		title(activity.metadata?.title) ||
		title(activity.new_value?.title) ||
		(activity.object_id ? `${activity.object_type} #${activity.object_id}` : (activity.object_type ?? ''))
	);
}

/**
 * A person's name however the log spelled it.
 *
 * @param user The entry's user.
 */
export function userName(user?: ActivityUser): string {
	return user?.display_name || user?.name || '';
}

/**
 * A logged value as text: objects as indented JSON, nothing as a dash.
 *
 * @param value Anything the log stored.
 */
export function showValue(value: unknown): string {
	if (value === null || value === undefined || value === '') {
		return '—';
	}

	return typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
}

/** One field of an entry's change: before, after, and whether it changed at all. */
export interface Change {
	key: string;
	before: string;
	after: string;
	changed: boolean;
}

/**
 * What changed in an entry, field by field, over the keys of both sides.
 *
 * @param before The old value.
 * @param after The new value.
 */
export function changesOf(before?: Record<string, unknown>, after?: Record<string, unknown>): Change[] {
	const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])];

	return keys.map((key) => {
		const was = showValue(before?.[key]);
		const now = showValue(after?.[key]);

		return { key, before: was, after: now, changed: was !== now };
	});
}
