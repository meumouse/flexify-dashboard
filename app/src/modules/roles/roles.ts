import { __ } from '@/core/i18n';

/**
 * The arithmetic of the role editor: slugs, capability groups and the set a role ends up with.
 */

/**
 * A role's name as WordPress would store it: lowercase ASCII, words joined by underscores.
 *
 * @param name What people see, e.g. "Gerente da Loja".
 */
export function slugify(name: string): string {
	return name
		.toLowerCase()
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/[^a-z0-9]+/g, '_')
		.replace(/^_+|_+$/g, '')
		.slice(0, 40);
}

/** Names of the groups the endpoint sorts capabilities into. */
export function groupLabels(): Record<string, string> {
	return {
		general: __('General'),
		posts: __('Posts'),
		pages: __('Pages'),
		media: __('Media'),
		users: __('Users'),
		plugins: __('Plugins'),
		themes: __('Themes'),
		settings: __('Settings'),
		other: __('Other'),
	};
}

/** A group of capabilities as the editor lists it. */
export interface CapabilityGroup {
	key: string;
	label: string;
	list: string[];
}

/**
 * The groups that have a capability matching the search, each with only the matching ones.
 *
 * A site can have hundreds of capabilities, most of them added by plugins; without groups and a
 * search the list is useless.
 *
 * @param grouped Group key → capabilities, from the endpoint.
 * @param search What was typed.
 */
export function filterGroups(grouped: Record<string, string[]>, search: string): CapabilityGroup[] {
	const labels = groupLabels();
	const text = search.trim().toLowerCase();

	return Object.entries(grouped)
		.map(([key, list]) => ({ key, label: labels[key] ?? key, list: list.filter((capability) => !text || capability.toLowerCase().includes(text)) }))
		.filter((group) => group.list.length > 0);
}

/**
 * The capabilities with a whole group turned on or off.
 *
 * @param chosen What the role has now.
 * @param list The group.
 * @param checked On or off.
 */
export function toggleAll(chosen: string[], list: string[], checked: boolean): string[] {
	return checked ? [...new Set([...chosen, ...list])] : chosen.filter((item) => !list.includes(item));
}

/**
 * Whether two lists of capabilities hold the same ones, whatever the order.
 *
 * @param a One list.
 * @param b The other.
 */
export function sameCapabilities(a: string[], b: string[]): boolean {
	return a.length === b.length && [...a].sort().join() === [...b].sort().join();
}
