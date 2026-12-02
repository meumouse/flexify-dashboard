import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { query } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';

/**
 * The themes of the site, through the panel's `themes` routes: `wp/v2/themes` only reads, and does
 * not say which themes have an update waiting or are broken.
 */

/** An installed theme. */
export interface Theme {
	/** The theme's folder: what WordPress identifies it by. */
	stylesheet: string;
	name: string;
	version: string;
	author: string;
	description: string;
	/** Address of the screenshot, or ''. */
	screenshot: string;
	tags: string[];
	active: boolean;
	/** Active, or the parent the active theme depends on: cannot be deleted. */
	in_use: boolean;
	/** Name of the parent theme, or ''. */
	parent: string;
	block_theme: boolean;
	update: { version: string; url: string } | null;
	auto_update: boolean;
	/** Why the theme is broken, or ''. */
	error: string;
	/** Where the active theme is customized (the site editor or the Customizer), or ''. */
	customize_url: string;
}

/** The answer of every `themes` route: the list as it is now, and what the user may do. */
export interface ThemesAnswer {
	themes: Theme[];
	can: { install: boolean; delete: boolean; update: boolean };
}

/** A theme of WordPress.org. */
export interface RepositoryTheme {
	slug: string;
	name: string;
	version: string;
	author: string;
	description: string;
	screenshot: string;
	/** 0 to 100. */
	rating: number;
	installs: number;
	preview_url: string;
	installed: boolean;
}

const KEY = ['themes'];

/** The installed themes. */
export function useThemes() {
	const { panel } = useApi();

	return useQuery({
		key: KEY,
		query: ({ signal }) => panel.request<ThemesAnswer>('GET', 'themes', undefined, { signal }),
	});
}

/**
 * Themes of WordPress.org: the popular ones, or what a search finds.
 *
 * @param search What was typed; empty asks for the popular ones.
 * @param enabled Whether to ask at all.
 */
export function useThemeRepository(search: MaybeRefOrGetter<string>, enabled: MaybeRefOrGetter<boolean>) {
	const { panel } = useApi();

	return useQuery({
		key: () => ['themes', 'repository', toValue(search)],
		enabled: () => toValue(enabled),
		staleTime: 300_000,
		query: async () => (await panel.requestPage<RepositoryTheme>(`themes/repository${query({ search: toValue(search) })}`)).items,
		placeholderData: (previous) => previous,
	});
}

/**
 * Every write of the screen. Each route answers with the list as it is afterwards, which goes
 * straight into the cache: the screen shows the result without asking again.
 */
export function useThemeActions() {
	const { panel } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	const action = <T>(request: (input: T) => Promise<ThemesAnswer>, message: string) =>
		useMutation({
			mutation: request,
			onSuccess: (answer) => {
				cache.setQueryData(KEY, answer);
				toasts.success(message);
			},
			onError: (error) => toasts.error(errorMessage(error)),
		});

	const path = (stylesheet: string) => `themes/${encodeURIComponent(stylesheet)}`;

	return {
		activate: action((stylesheet: string) => panel.request<ThemesAnswer>('POST', `${path(stylesheet)}/activate`), __('Theme activated')),
		update: action((stylesheet: string) => panel.request<ThemesAnswer>('POST', `${path(stylesheet)}/update`), __('Theme updated')),
		remove: action((stylesheet: string) => panel.request<ThemesAnswer>('DELETE', path(stylesheet)), __('Theme deleted')),
		setAutoUpdate: action(
			({ stylesheet, enabled }: { stylesheet: string; enabled: boolean }) => panel.request<ThemesAnswer>('POST', `${path(stylesheet)}/auto-update`, { enabled }),
			__('Automatic updates changed'),
		),
		install: action((slug: string) => panel.request<ThemesAnswer>('POST', `themes/repository/${encodeURIComponent(slug)}/install`), __('Theme installed')),
		/** From a ZIP. A failure is shown in the dialog, next to the file, instead of in a toast. */
		upload: useMutation({
			mutation: ({ file, onProgress }: { file: File; onProgress?: (sent: number) => void }) => {
				const body = new FormData();

				body.append('theme_zip', file, file.name);

				return panel.upload<ThemesAnswer>('themes/install', body, onProgress);
			},
			onSuccess: (answer) => {
				cache.setQueryData(KEY, answer);
				toasts.success(__('Theme installed'));
			},
		}),
	};
}
