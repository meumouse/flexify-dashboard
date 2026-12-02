import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';

/**
 * Plugins as the routes of the plugin describe them, and the arithmetic of the plugins screen.
 */

/** A link a plugin adds to its row (Settings, Docs). */
export interface PluginLink {
	label: string;
	url: string;
	external?: boolean;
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
	/** What "View details" opens; null when the plugin has no directory card. */
	details_slug?: string | null;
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
 * Stars out of five for a rating out of a hundred, which is how the directory rates.
 *
 * @param rating 0–100.
 */
export function starsOf(rating?: number | null): number {
	return Math.round(((rating ?? 0) / 100) * 5);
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
