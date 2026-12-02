import { PiniaColada } from '@pinia/colada';
import { createPinia } from 'pinia';
import { createApp, type App, type Component } from 'vue';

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
 * @param setup Extra installation for this screen (a router, a plugin), run before mounting.
 * @returns The app, or `null` when the mount point is not on the page.
 */
export function mountScreen(mountId: string, root: Component, setup?: (app: App) => void): App | null {
	const container = document.getElementById(mountId);

	if (!container) {
		return null;
	}

	if (!container.closest('.flexify-dashboard-isolation')) {
		container.classList.add('flexify-dashboard-isolation');
	}

	const app = createApp(root);

	app.use(createPinia());
	app.use(PiniaColada, {
		queryOptions: {
			// Admin data changes when someone acts on it, and mutations invalidate what they touch:
			// thirty seconds of trust saves the refetch storm of switching tabs back and forth.
			staleTime: 30_000,
			// A screen left and reopened within five minutes starts from what it showed.
			gcTime: 300_000,
		},
	});
	setup?.(app);
	app.mount(container);

	return app;
}
