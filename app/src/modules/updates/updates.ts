/**
 * Dashboard → Updates as data: what the `updates` route answers, and the list of things to update
 * that the screen walks through.
 */

/** A plugin or a theme with a newer version. */
export interface ItemUpdate {
	name: string;
	version: string;
	new_version: string;
	/** WordPress has where to download it from. False for an extension that needs a licence first. */
	has_package: boolean;
}

export interface PluginUpdate extends ItemUpdate {
	file: string;
	/** What the `plugin/update` route takes: the folder, or the file without `.php`. */
	slug: string;
}

export interface ThemeUpdate extends ItemUpdate {
	stylesheet: string;
}

/** The answer of the `updates` route. */
export interface UpdatesAnswer {
	/** Null when the user may not update WordPress. */
	core: { current: string; latest: string; locale: string; auto_major: boolean; auto_fixed: boolean } | null;
	plugins: PluginUpdate[];
	themes: ThemeUpdate[];
	/** How many translations have a newer version. */
	translations: number;
	last_checked: string;
	/** WordPress writes files without asking for FTP credentials. */
	direct: boolean;
	can: { core: boolean; plugins: boolean; themes: boolean; translations: boolean };
}

/** One thing to update, as the screen lists and selects it. */
export interface UpdateTask {
	/** `plugin:akismet`, `theme:twentytwentyfour`, `translations`. */
	id: string;
	kind: 'plugin' | 'theme' | 'translations';
	name: string;
	/** `1.0 → 2.0`, or '' for the translations. */
	versions: string;
	/** The route that runs it. */
	path: string;
	/** Why it cannot be run from here, or ''. */
	blocked: string;
}

/**
 * Everything that can be updated besides WordPress itself, in the order it is run: plugins, themes,
 * then the translations — which follow the versions of what was just updated.
 *
 * @param answer The route's answer.
 * @param noPackage What to say of an item WordPress cannot download.
 */
export function updateTasks(answer: UpdatesAnswer, noPackage: string): UpdateTask[] {
	const versions = (item: ItemUpdate) => `${item.version} → ${item.new_version}`;

	return [
		...answer.plugins.map<UpdateTask>((plugin) => ({ id: `plugin:${plugin.file}`, kind: 'plugin', name: plugin.name, versions: versions(plugin), path: `plugin/update/${plugin.slug}`, blocked: plugin.has_package ? '' : noPackage })),
		...answer.themes.map<UpdateTask>((theme) => ({
			id: `theme:${theme.stylesheet}`,
			kind: 'theme',
			name: theme.name,
			versions: versions(theme),
			path: `themes/${encodeURIComponent(theme.stylesheet)}/update`,
			blocked: theme.has_package ? '' : noPackage,
		})),
		...(answer.translations > 0 && answer.can.translations ? [{ id: 'translations', kind: 'translations' as const, name: '', versions: '', path: 'updates/translations', blocked: '' }] : []),
	];
}

/** How many updates are waiting, WordPress included. */
export function pendingCount(answer: UpdatesAnswer): number {
	return (answer.core?.latest ? 1 : 0) + answer.plugins.length + answer.themes.length + (answer.translations > 0 ? 1 : 0);
}
