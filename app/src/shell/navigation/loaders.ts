import type { App } from 'vue';
import type { ScreenOptions } from '@/core/mount';

/** A screen module (`app/src/screens/<name>.ts`), as the shell uses it. */
export interface ScreenModule {
	mount: (options?: ScreenOptions) => App | null;
}

/**
 * How the shell gets the code of each screen it hosts, by the screen's name.
 *
 * Every screen is its own chunk, downloaded when the shell first goes there — the same chunk the
 * screen's entry loads when the page loads it, so nothing is built twice. A name here needs a rule
 * in `@/shared/navigation/screens` saying which address it lives at.
 */
export const SCREEN_LOADERS: Record<string, () => Promise<ScreenModule>> = {
	users: () => import('@/screens/users'),
	media: () => import('@/screens/media'),
	comments: () => import('@/screens/comments'),
	dashboard: () => import('@/screens/dashboard'),
	posts: () => import('@/screens/posts'),
	taxonomies: () => import('@/screens/taxonomies'),
	'site-settings': () => import('@/screens/site-settings'),
	tools: () => import('@/screens/tools'),
	'site-health': () => import('@/screens/site-health'),
	privacy: () => import('@/screens/privacy'),
	updates: () => import('@/screens/updates'),
	themes: () => import('@/screens/themes'),
	'file-editor': () => import('@/screens/file-editor'),
	'nav-menus': () => import('@/screens/nav-menus'),
	plugins: () => import('@/screens/plugins'),
	settings: () => import('@/screens/settings'),
	'menu-creator': () => import('@/screens/menu-creator'),
	'admin-notices': () => import('@/screens/admin-notices'),
	'activity-log': () => import('@/screens/activity-log'),
	database: () => import('@/screens/database'),
	'role-editor': () => import('@/screens/role-editor'),
	'design-system': () => import('@/screens/design-system'),
};

/**
 * The name of the screen behind a Vite entry.
 *
 * @param entry Entry as the PHP names it, e.g. `entries/users.ts`.
 */
export function screenOfEntry(entry: string): string {
	return entry.replace(/^entries\//, '').replace(/\.ts$/, '');
}
