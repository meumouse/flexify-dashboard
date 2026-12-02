import { bootJson } from '@/core/boot';

/** Id of the JSON block `ToolsPage::get_boot_json()` prints next to the mount point. */
export const TOOLS_BOOT_ID = 'fd-tools-page-data';

type Choice = { value: string; label: string };

/** A kind of content the export offers, with the filters core has for it. */
export interface ExportType {
	value: string;
	label: string;
	/** Which of `category`, `author`, `dates`, `status` apply. */
	filters: string[];
	/** Months with content of this kind, newest first. */
	months?: Choice[];
	/** People who wrote something of this kind. */
	authors?: Choice[];
}

/** An importer: registered by a plugin (it can be run), or a popular one still to install. */
export interface Importer {
	id: string;
	name: string;
	description: string;
	/** The importer's own screen, or '' when it is not active. */
	run_url: string;
	/** WordPress.org slug of the plugin that brings it, or '' when the user may not install plugins. */
	plugin: string;
	/** The plugin is on the site (active or not). */
	installed: boolean;
}

/** What the page printed: one of the three views, with its data. */
export interface ToolsScreen {
	view: 'tools' | 'import' | 'export';
	tabs: { id: string; label: string; url: string }[];
	/** Tools: the other tools of WordPress this user may open. */
	links?: { id: string; url: string }[];
	/** Tools: plugins print cards of their own on the native screen. */
	plugin_tools?: boolean;
	importers?: Importer[];
	download_url?: string;
	types?: ExportType[];
	statuses?: Choice[];
	categories?: Choice[];
}

const EMPTY: ToolsScreen = { view: 'tools', tabs: [] };

/** The Tools page as the PHP printed it. */
export function toolsScreen(): ToolsScreen {
	return bootJson<ToolsScreen>(TOOLS_BOOT_ID, EMPTY);
}
