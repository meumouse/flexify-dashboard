import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import type { BadgeTone } from '@/ui/Badge.vue';

/**
 * Plugins as the routes of the plugin describe them, and the arithmetic of the plugins screen.
 */

/** A link a plugin adds to its row (Settings, Docs). */
export interface PluginLink {
	label: string;
	url: string;
	external?: boolean;
}

/** A plugin another one names in its "Requires Plugins" header, and how it stands on this site. */
export interface RequiredPlugin {
	/** The directory slug, which is the plugin's folder. */
	slug: string;
	/** The plugin's name, or its slug when the site has never learned the name. */
	name: string;
	installed: boolean;
	active: boolean;
}

/** An installed plugin (`flexify-dashboard/v1/plugins`, and the JSON block `InstalledPlugins` prints). */
export interface Plugin {
	Name: string;
	PluginURI: string;
	Version: string;
	Description: string;
	Author: string;
	AuthorURI: string;
	RequiresWP?: string;
	RequiresPHP?: string;
	active: boolean;
	/** The plugin file, which is what every route identifies a plugin by. */
	slug: string;
	splitSlug: string;
	has_update: boolean;
	new_version?: string;
	auto_update_enabled: boolean;
	/** The sharpest icon the update check knows of; empty when the plugin has none. */
	icon?: string;
	/** The icon for the dark theme, when it differs; empty for almost every plugin. */
	icon_dark?: string;
	/** What "View details" opens; null when the plugin has no directory card. */
	details_slug?: string | null;
	/** The plugins it cannot run without; empty for most. */
	requires_plugins?: RequiredPlugin[];
	/** Links the plugin adds next to "Deactivate", such as Settings. */
	action_links?: PluginLink[];
	/** Links the plugin adds under its description, such as Docs or Support. */
	row_meta?: PluginLink[];
}

/** A plugin's card in the directory (`plugin/information/{slug}`). */
export interface PluginInformation {
	name: string;
	slug: string;
	version: string;
	author: string;
	homepage: string;
	requires: string;
	requires_php: string;
	tested: string;
	last_updated: string;
	rating: number | null;
	num_ratings: number;
	active_installs: number;
	banners: Record<string, string>;
	icons: Record<string, string>;
	/** Section name to HTML, already cut down to safe tags by the server. */
	sections: Record<string, string>;
}

/** A search result of the WordPress.org directory. */
export interface RepoPlugin {
	slug: string;
	name: string;
	short_description: string;
	author: string;
	version: string;
	rating?: number;
	num_ratings?: number;
	active_installs?: number;
	icons?: Record<string, string>;
	homepage?: string;
}

/** One page of the WordPress.org directory, as `query_plugins` answers it. */
export interface RepoPage {
	/** The directory counts the pages itself, and stops short of the last result of a broad search. */
	info?: { page: number; pages: number; results: number };
	plugins: RepoPlugin[];
}

/** What `plugin/install` answers for an uploaded ZIP. */
export interface UploadedPlugin {
	success: boolean;
	message: string;
	/** Missing when the plugin went in but its main file could not be told. */
	plugin?: { Name: string; Version: string; slug: string; active: boolean };
	was_update?: boolean;
}

/** Id of the JSON block the plugins page prints (`InstalledPlugins::SCRIPT_ID`). */
export const PLUGINS_SCRIPT_ID = 'fd-plugins-data';

/**
 * The `plugin/*` routes take the plugin's slug, not its file: the folder for a plugin in one
 * (`woocommerce/woocommerce.php` → `woocommerce`), the file name without `.php` for a plugin that is
 * a single file (`hello.php` → `hello`). The server finds the file from it (`PluginManager::get_plugin_file`).
 *
 * @param file e.g. `woocommerce/woocommerce.php`.
 */
export function pluginPath(file: string): string {
	const slug = file.includes('/') ? file.slice(0, file.indexOf('/')) : file.replace(/\.php$/, '');

	return encodeURIComponent(slug);
}

/**
 * The page is printed inside the admin, where plugins register the links for their row; the REST
 * route is not, and many plugins register nothing there. So a refetch keeps the links the page saw,
 * unless the plugin was switched on or off since: that is when they change.
 *
 * @param fresh What the REST route answered.
 * @param printed What the page printed.
 */
export function keepAdminLinks(fresh: Plugin[], printed: Plugin[]): Plugin[] {
	const byFile = new Map(printed.map((plugin) => [plugin.slug, plugin]));

	return fresh.map((plugin) => {
		const seen = byFile.get(plugin.slug);

		if (!seen || seen.active !== plugin.active) {
			return plugin;
		}

		return { ...plugin, action_links: seen.action_links, row_meta: seen.row_meta, details_slug: plugin.details_slug ?? seen.details_slug };
	});
}

/**
 * How a required plugin is written on a card. One that is active needs only its name; one that is
 * not says what is missing in words, because the colour alone would not reach everyone.
 *
 * @param required The required plugin.
 */
export function requirementBadge(required: RequiredPlugin): { label: string; tone: BadgeTone } {
	const name = htmlToText(required.name);

	if (required.active) {
		return { label: name, tone: 'success' };
	}

	return required.installed ? { label: sprintf(__('%s (inactive)'), name), tone: 'warning' } : { label: sprintf(__('%s (not installed)'), name), tone: 'danger' };
}

/**
 * The installed plugin a directory result is, if any. The directory gives the folder; a site has the
 * plugin as `folder/file.php`.
 *
 * @param slug Directory slug.
 * @param installed The installed plugins.
 */
export function isInstalled(slug: string, installed: Plugin[]): Plugin | undefined {
	return installed.find((plugin) => plugin.splitSlug === slug || plugin.slug.startsWith(`${slug}/`));
}

/**
 * Install counts the way the directory writes them: 400+, 60k+, 8M+.
 *
 * @param count Active installations.
 */
export function formatInstalls(count?: number): string {
	if (!count) {
		return '—';
	}

	if (count >= 1_000_000) {
		return `${Math.floor(count / 1_000_000)}M+`;
	}

	if (count >= 1000) {
		return `${Math.floor(count / 1000)}k+`;
	}

	return `${count}+`;
}

/**
 * The icon of a directory plugin, sharpest first, as the installed list picks it.
 *
 * @param plugin Directory search result.
 */
export function repoIcon(plugin: RepoPlugin): string {
	const icons = plugin.icons ?? {};

	return icons.svg || icons['2x'] || icons['1x'] || icons.default || '';
}

/**
 * Stars out of five, to one decimal, for a rating out of a hundred, which is how the directory rates.
 *
 * @param rating 0–100.
 */
export function starsOf(rating?: number | null): number {
	const stars = Math.round(((rating ?? 0) / 100) * 50) / 10;

	return Math.min(5, Math.max(0, stars));
}

/**
 * How much of one star is filled, from 0 to 1: 4.6 stars fill the first four and 60% of the fifth.
 *
 * @param stars Stars out of five.
 * @param index Position of the star, from 1.
 */
export function starFill(stars: number, index: number): number {
	return Math.min(1, Math.max(0, stars - (index - 1)));
}

/** The views of the installed list. */
export type PluginView = 'installed' | 'active' | 'inactive' | 'updates';

/**
 * The plugins of a view that match a search (name, description or author).
 *
 * @param plugins Every installed plugin.
 * @param view Which ones.
 * @param search What was typed.
 */
export function filterPlugins(plugins: Plugin[], view: string, search: string): Plugin[] {
	const text = search.trim().toLowerCase();
	const inView = (plugin: Plugin) => (view === 'active' ? plugin.active : view === 'inactive' ? !plugin.active : view === 'updates' ? plugin.has_update : true);
	const matches = (plugin: Plugin) =>
		!text || [plugin.Name, htmlToText(plugin.Description), htmlToText(plugin.Author)].some((value) => value.toLowerCase().includes(text));

	return plugins.filter((plugin) => inView(plugin) && matches(plugin));
}

/**
 * How many plugins each view holds.
 *
 * @param plugins Every installed plugin.
 */
export function countViews(plugins: Plugin[]): Record<PluginView, number> {
	return {
		installed: plugins.length,
		active: plugins.filter((plugin) => plugin.active).length,
		inactive: plugins.filter((plugin) => !plugin.active).length,
		updates: plugins.filter((plugin) => plugin.has_update).length,
	};
}

/**
 * The name of a section of a directory card.
 *
 * @param name e.g. `changelog`.
 */
export function sectionLabel(name: string): string {
	const labels: Record<string, string> = {
		description: __('Description'),
		installation: __('Installation'),
		faq: __('FAQ'),
		screenshots: __('Screenshots'),
		changelog: __('Changelog'),
		other_notes: __('Other notes'),
	};

	return labels[name] ?? name.replace(/_/g, ' ');
}

/**
 * The day of a directory date ("2026-11-20 3:04pm GMT"); the time is not worth reading.
 *
 * @param value The directory's date.
 */
export function formatDay(value: string): string {
	const day = new Date(`${value.slice(0, 10)}T00:00:00`);

	return Number.isNaN(day.getTime()) ? value : day.toLocaleDateString(document.documentElement.lang || undefined, { dateStyle: 'medium' });
}

/** A MeuMouse.com extension, from the MDS catalog (`flexify-dashboard/v1/extensions`). */
export interface Extension {
	slug: string;
	name: string;
	/** Empty until the catalog publishes one. */
	description: string;
	category: string;
	distribution: 'free' | 'licensed';
	version: string;
	requires: string;
	requires_php: string;
	homepage: string;
	purchase_url: string;
	logo_url: string;
	installed: boolean;
	active: boolean;
	/** The plugin file on this site, when it is installed. */
	file: string;
	installed_version: string;
	/** A free extension with a public package, which this site can install by itself. */
	installable: boolean;
}

/** What `flexify-dashboard/v1/extensions` answers. */
export interface ExtensionCatalog {
	items: Extension[];
	/** The catalog did not answer: these are the last items that arrived. */
	stale: boolean;
	fetched_at: number;
}

/** Where a licensed extension is bought when the catalog names no page of its own. */
export const MEUMOUSE_STORE_URL = 'https://meumouse.com/';

/**
 * The address of the WordPress.org directory for what was typed: the search, or — with nothing
 * typed, as the core "Add Plugins" screen opens — the featured plugins.
 *
 * @param search What was typed.
 * @param page Which page of the results, from 1.
 * @param perPage How many plugins a page has.
 */
export function repositoryUrl(search: string, page = 1, perPage = 12): URL {
	const url = new URL('https://api.wordpress.org/plugins/info/1.2/');
	const term = search.trim();

	url.searchParams.set('action', 'query_plugins');

	if (term) {
		url.searchParams.set('request[search]', term);
	} else {
		url.searchParams.set('request[browse]', 'featured');
	}

	url.searchParams.set('request[page]', String(Math.max(1, Math.trunc(page) || 1)));
	url.searchParams.set('request[per_page]', String(perPage));
	url.searchParams.set('request[fields][short_description]', '1');
	url.searchParams.set('request[fields][icons]', '1');

	return url;
}

/**
 * The host of a site, for the link in the corner of a card ("meumouse.com"), or empty when the
 * address is not one.
 *
 * @param url An address.
 */
export function siteHost(url?: string | null): string {
	if (!url) {
		return '';
	}

	try {
		return new URL(url).hostname.replace(/^www\./, '');
	} catch {
		return '';
	}
}

/**
 * The extensions that match what was typed, by name, description or category.
 *
 * @param items The catalog.
 * @param search What was typed.
 */
export function filterExtensions(items: Extension[], search: string): Extension[] {
	const term = search.trim().toLocaleLowerCase();

	if (!term) {
		return items;
	}

	return items.filter((item) => [item.name, item.description, item.category].some((text) => text.toLocaleLowerCase().includes(term)));
}

/**
 * Initials for an extension without a logo ("Bling ERP para WooCommerce" → "BE").
 *
 * @param name The extension's name.
 */
export function initialsOf(name: string): string {
	const words = name
		.replace(/\b(para|for|de|do|da|e|and|the)\b/gi, ' ')
		.split(/\s+/)
		.filter(Boolean);

	return words
		.slice(0, 2)
		.map((word) => word[0]?.toLocaleUpperCase() ?? '')
		.join('');
}
