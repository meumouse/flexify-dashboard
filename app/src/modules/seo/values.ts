import { ROBOTS_FLAGS, type SeoSectionName, type SeoValues } from './types';

/**
 * The arithmetic of the SEO form, apart from how it is fetched or drawn.
 */

/** The values of each part of the form: `Form::SECTIONS` on the server. */
export const SECTION_KEYS: Record<SeoSectionName, (keyof SeoValues)[]> = {
	general: ['title', 'description', 'focus_keyword', 'cornerstone'],
	advanced: ['canonical', 'robots'],
	social: ['social'],
};

/** Where search engines start to cut a title and a description, in characters. */
export const TITLE_LENGTH = 60;
export const DESCRIPTION_LENGTH = 160;

/** The values of an object nothing was stored for. */
export function emptyValues(): SeoValues {
	return {
		title: '',
		description: '',
		focus_keyword: '',
		cornerstone: false,
		canonical: '',
		robots: { index: 'default', nofollow: false, noarchive: false, nosnippet: false, noimageindex: false },
		social: { title: '', description: '', image: '', image_id: 0 },
	};
}

/** A copy the form can change without touching what the query holds. */
export function cloneValues(values: SeoValues | undefined): SeoValues {
	const source = values ?? emptyValues();

	return { ...source, robots: { ...source.robots }, social: { ...source.social } };
}

/** A value as it compares: text without the spaces around it. */
function comparable(value: unknown): string {
	return JSON.stringify(value, (_key, inner) => (typeof inner === 'string' ? inner.trim() : inner));
}

/**
 * What a save sends: the values that differ from what is stored, among the parts the user may edit.
 * The server keeps every key that is left out, so a part the user cannot see is never written.
 *
 * @param draft What the form holds.
 * @param stored What the server last answered.
 * @param sections The parts the user may edit.
 */
export function changedValues(draft: SeoValues, stored: SeoValues, sections: Partial<Record<SeoSectionName, boolean>>): Partial<SeoValues> {
	const changed: Partial<SeoValues> = {};

	for (const section of Object.keys(SECTION_KEYS) as SeoSectionName[]) {
		if (!sections[section]) {
			continue;
		}

		for (const key of SECTION_KEYS[section]) {
			if (comparable(draft[key]) !== comparable(stored[key])) {
				Object.assign(changed, { [key]: draft[key] });
			}
		}
	}

	return changed;
}

/**
 * How a length compares to what a search engine shows: `short` while there is room for more than
 * half of it, `long` past the cut.
 *
 * @param length Characters of the text as it would be shown.
 * @param limit Where it is cut.
 */
export function lengthTone(length: number, limit: number): 'empty' | 'short' | 'good' | 'long' {
	if (!length) {
		return 'empty';
	}

	if (length > limit) {
		return 'long';
	}

	return length < limit / 2 ? 'short' : 'good';
}

/**
 * An address the way a result shows it: the host, then each part of the path after a `›`.
 *
 * @param url Address of the object.
 */
export function breadcrumbOf(url: string): string {
	try {
		const { host, pathname } = new URL(url);

		return [host, ...pathname.split('/').filter(Boolean).map((part) => decodeURIComponent(part))].join(' › ');
	} catch {
		return url;
	}
}

/**
 * Whether robots are told anything by the object itself. With `all`, following the default leaves
 * every directive to the object's kind and the flags have nothing to say.
 *
 * @param index What the form holds for indexing.
 * @param inherit What following the default takes along.
 */
export function flagsEditable(index: SeoValues['robots']['index'], inherit: 'all' | 'index'): boolean {
	return inherit === 'index' || index !== 'default';
}

/** The robots of the form as a save sends them: no flag is kept under a default that covers them. */
export function normalizedRobots(robots: SeoValues['robots'], inherit: 'all' | 'index'): SeoValues['robots'] {
	if (flagsEditable(robots.index, inherit)) {
		return robots;
	}

	return { index: 'default', ...Object.fromEntries(ROBOTS_FLAGS.map((flag) => [flag, false])) } as SeoValues['robots'];
}
