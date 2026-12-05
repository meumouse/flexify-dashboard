import { settingsConfig } from '@/shared/settings/settings-config.js';

/**
 * The settings, as the shared schema describes them, and the arithmetic of the settings screen:
 * which ones a search finds, which ones apply now, and what goes to the server.
 *
 * The schema is plain JavaScript shared with the 2.0.0 extensions; this gives it a type and keeps
 * the rules where a test can reach them without drawing anything.
 */

/** The kinds of field the schema knows. */
export type SettingType =
	| 'toggle'
	| 'input'
	| 'password'
	| 'number'
	| 'text'
	| 'select'
	| 'image-select'
	| 'user-role-select'
	| 'post-type-select'
	| 'plugin-select'
	| 'custom';

/** One setting of the schema. */
export interface SettingDefinition {
	/** Key inside the `flexify_dashboard_settings` option. */
	id: string;
	/** Section of the screen it is shown in. */
	category: string;
	type: SettingType;
	label: string;
	description?: string;
	/** Shown but locked until the site has a licence. */
	requiresActivation?: boolean;
	componentProps?: Record<string, unknown>;
	/** Options of a select, built when asked so their labels are translated in the current language. */
	getOptions?: () => { value: string; label: string }[];
	/** Name of the renderer of a setting that is a small screen of its own (`type: 'custom'`). */
	customRender?: string;
	/** Shown only when this says so, given the settings as they are now. */
	condition?: (settings: Settings) => boolean;
}

/** The plugin's settings, which live in one WordPress option. */
export type Settings = Record<string, unknown>;

/**
 * Every setting of the schema, in schema order.
 *
 * A function and not a constant: the schema translates its labels when it is evaluated, so reading
 * it through here keeps call sites from caching it before the translations are in.
 */
export function settingDefinitions(): SettingDefinition[] {
	return settingsConfig as unknown as SettingDefinition[];
}

/**
 * Values written by endpoints of their own, which encrypt them. Sending them back with everything
 * else would overwrite the encrypted value with whatever the screen happens to hold — usually
 * nothing.
 */
export const SAVED_ELSEWHERE = ['google_analytics_service_account', 'google_recaptcha_secret_key'];

/**
 * Whether a search finds a setting: by its label, its description or its key.
 *
 * @param setting The setting.
 * @param search What was typed; empty finds everything.
 */
export function matchesSearch(setting: SettingDefinition, search: string): boolean {
	const text = search.trim().toLowerCase();

	return !text || setting.label.toLowerCase().includes(text) || (setting.description ?? '').toLowerCase().includes(text) || setting.id.toLowerCase().includes(text);
}

/**
 * Whether a setting applies to the settings as they are now. One that says when it applies is only
 * shown when it does.
 *
 * @param setting The setting.
 * @param settings The current (draft) settings.
 */
export function isApplicable(setting: SettingDefinition, settings: Settings): boolean {
	if (typeof setting.condition !== 'function') {
		return true;
	}

	try {
		return setting.condition(settings) !== false;
	} catch {
		// A condition that throws is a condition that cannot be met.
		return false;
	}
}

/**
 * The settings a section or a search shows: a search looks through every section.
 *
 * @param definitions The schema.
 * @param settings The current (draft) settings, for the conditions.
 * @param category The chosen section.
 * @param search The search, which wins over the section.
 */
export function visibleSettings(definitions: SettingDefinition[], settings: Settings, category: string, search: string): SettingDefinition[] {
	return definitions.filter((setting) => (search.trim() ? matchesSearch(setting, search) : setting.category === category) && isApplicable(setting, settings));
}

/**
 * How many settings each section has, for the counter next to its name.
 *
 * @param definitions The schema.
 */
export function countByCategory(definitions: SettingDefinition[]): Record<string, number> {
	return definitions.reduce<Record<string, number>>((counts, setting) => {
		counts[setting.category] = (counts[setting.category] ?? 0) + 1;

		return counts;
	}, {});
}

/**
 * Turn the entities of a stored value back into the characters that were typed. `<textarea>` holds
 * raw text, so the parser decodes entities and leaves anything that looks like a tag alone.
 */
function decodeEntities(value: string): string {
	const textarea = document.createElement('textarea');

	textarea.innerHTML = value;

	return textarea.value;
}

/**
 * The settings as the REST API returned them, ready for the screen.
 *
 * The CSS comes back with its angle brackets escaped, and an editor has to show what was written,
 * not what WordPress stored. A site saved before the resizable sidebar existed has no value for it,
 * and the shell takes that as on: the switch has to say the same.
 *
 * @param stored `flexify_dashboard_settings` from `GET wp/v2/settings`.
 */
export function fromStored(stored: Settings | null | undefined): Settings {
	const settings = { ...(stored ?? {}) };

	if (typeof settings.custom_css === 'string') {
		settings.custom_css = decodeEntities(settings.custom_css);
	}

	if (typeof settings.sidebar_resizable !== 'boolean') {
		settings.sidebar_resizable = true;
	}

	return settings;
}

/**
 * What the screen sends when it saves: everything but the values other endpoints own.
 *
 * @param settings The draft.
 */
export function settingsToSave(settings: Settings): Settings {
	const payload = { ...settings };

	SAVED_ELSEWHERE.forEach((key) => delete payload[key]);

	return payload;
}

/**
 * Whether the draft differs from what is stored. Compared as JSON: the settings are plain data, and
 * a deep comparison of nested lists (text pairs, remote sites) is what this amounts to.
 *
 * @param draft The draft.
 * @param stored What the server has.
 */
export function hasChanges(draft: Settings | null, stored: Settings | null | undefined): boolean {
	return Boolean(draft && stored && JSON.stringify(draft) !== JSON.stringify(stored));
}

/**
 * A site address, as the REST client will have to use it: with a scheme, without a trailing slash
 * or a path. `null` when it is not an address.
 *
 * @param value What was typed.
 */
export function normaliseSiteUrl(value: string): string | null {
	const trimmed = value.trim().replace(/\/+$/, '');

	if (!trimmed) {
		return null;
	}

	const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

	try {
		return new URL(withScheme).origin;
	} catch {
		return null;
	}
}

/** The families offered from Google Fonts. */
export const GOOGLE_FONTS = [
	'Inter',
	'Roboto',
	'Open Sans',
	'Lato',
	'Montserrat',
	'Poppins',
	'Nunito',
	'Raleway',
	'Rubik',
	'Work Sans',
	'DM Sans',
	'Manrope',
	'Plus Jakarta Sans',
	'Space Grotesk',
	'Outfit',
	'Sora',
	'Figtree',
	'Playfair Display',
	'Merriweather',
	'Lora',
	'PT Serif',
	'Libre Baskerville',
	'JetBrains Mono',
	'Fira Code',
	'Source Code Pro',
	'IBM Plex Mono',
	'Bebas Neue',
	'Oswald',
];

/** Every weight a Google family may have. */
export const FONT_WEIGHTS = ['100', '200', '300', '400', '500', '600', '700', '800', '900'];

/** The weights loaded until the user picks others. */
export const DEFAULT_FONT_WEIGHTS = ['300', '400', '500', '600', '700'];

/**
 * The stylesheet Google serves for a family and the weights that are wanted.
 *
 * @param family e.g. `Plus Jakarta Sans`.
 * @param weights e.g. `['400', '700']`, in any order.
 */
export function googleFontUrl(family: string, weights: string[]): string {
	return `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@${[...weights].sort().join(';')}&display=swap`;
}

/**
 * Add or remove a weight; never leaves the list empty, since a family with no weight loads nothing.
 *
 * @param weights The weights chosen now.
 * @param weight The one clicked.
 */
export function toggleWeight(weights: string[], weight: string): string[] {
	const next = weights.includes(weight) ? weights.filter((item) => item !== weight) : [...weights, weight];

	return next.length ? next : ['400'];
}

/**
 * The white-label text replacements as pairs, whatever shape they were stored in.
 *
 * @param value The stored value.
 */
export function asPairs(value: unknown): [string, string][] {
	return Array.isArray(value) ? value.map((pair) => (Array.isArray(pair) ? [String(pair[0] ?? ''), String(pair[1] ?? '')] : ['', ''])) : [];
}

/**
 * A list of stylesheet addresses from the lines a person typed, blank lines left out.
 *
 * @param text One address per line.
 */
export function linesToList(text: string): string[] {
	return text
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean);
}
