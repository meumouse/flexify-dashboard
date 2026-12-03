import { PiniaColada } from '@pinia/colada';
import { createPinia, type Pinia } from 'pinia';
import { createApp, type App, type Component, type InjectionKey } from 'vue';

/** What the shell shares with a screen it hosts. Empty when the page loaded the screen itself. */
export interface ScreenOptions {
	/**
	 * The shell's Pinia. A hosted screen uses it instead of making its own, so the server-data cache
	 * outlives the screen: a list left and reopened is drawn from it at once.
	 */
	pinia?: Pinia;
}

/**
 * Whether the screen runs on the shell's Pinia. Stores are then shared with the shell, so whatever
 * draws from a store once per document (the confirmation dialog, the media picker) is drawn by the
 * shell, and the screen must not draw it a second time.
 */
export const HOSTED_BY_SHELL: InjectionKey<boolean> = Symbol('fd-hosted-by-shell');

let activeScreen: App | null = null;

/**
 * Unmount the screen on the page, if there is one. The shell calls it right before it mounts the
 * screen it navigated to; the first screen of a document was mounted by its own entry, and this is
 * how the shell reaches it.
 */
export function unmountActiveScreen(): void {
	activeScreen?.unmount();
	activeScreen = null;
}

/** Whether a screen of the panel is mounted on the page. */
export function hasActiveScreen(): boolean {
	return activeScreen !== null;
}

/**
 * Mount a Vue screen into the admin page.
 *
 * Every screen goes through here so they all get the same things:
 *
 * - Pinia, for application state (`stores/`);
 * - Pinia Colada, the server-data cache on top of it: a list opened twice in a session is drawn
 *   from the cache at once and refreshed behind it, and two widgets asking for the same route share
 *   one request;
 * - the isolation wrapper the plugin CSS is scoped to (`.flexify-dashboard-isolation`, see
 *   docs/arquitetura-css.md), added around the mount point so a PHP page only prints `<div id>`.
 *
 * @param mountId Id of the element the PHP page prints.
 * @param root The screen's root component.
 * @param options.setup Extra installation for this screen (a router, a plugin), run before mounting.
 * @param options.isolate Scope the plugin CSS to the mount point (default). The admin shell turns it off:
 *                        it hosts WordPress's own page, which the scoped preflight must not reach, and
 *                        isolates its own parts one by one instead.
 * @param options.pinia The shell's Pinia, when the shell hosts the screen (see {@link ScreenOptions}).
 * @param options.screen Whether this is the screen of the page (default). Off for what only sits on a
 *                       page — the shell around it, a bar above somebody else's screen — which the
 *                       shell must not take for a screen it may swap.
 * @returns The app, or `null` when the mount point is not on the page.
 */
export function mountScreen(mountId: string, root: Component, options: ScreenOptions & { setup?: (app: App) => void; isolate?: boolean; screen?: boolean } = {}): App | null {
	const container = document.getElementById(mountId);

	if (!container) {
		return null;
	}

	if (options.isolate !== false && !container.closest('.flexify-dashboard-isolation')) {
		container.classList.add('flexify-dashboard-isolation');
	}

	const app = createApp(root);

	app.use(options.pinia ?? createPinia());
	// Installed per app even on a shared Pinia: the plugin is what gives this app's components the
	// cache, and the cache itself lives in the Pinia, so it is the same one.
	app.use(PiniaColada, {
		queryOptions: {
			// Admin data changes when someone acts on it, and mutations invalidate what they touch:
			// thirty seconds of trust saves the refetch storm of switching tabs back and forth.
			staleTime: 30_000,
			// A screen left and reopened within five minutes starts from what it showed.
			gcTime: 300_000,
		},
	});
	app.provide(HOSTED_BY_SHELL, options.pinia !== undefined);
	options.setup?.(app);
	app.mount(container);

	if (options.screen !== false) {
		activeScreen = app;
	}

	return app;
}
