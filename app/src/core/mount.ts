import { createPinia } from 'pinia';
import { createApp, type App, type Component } from 'vue';

/**
 * Mount a Vue screen into the admin page.
 *
 * Every screen goes through here so they all get the same things: Pinia, and the isolation wrapper
 * the plugin CSS is scoped to (`.flexify-dashboard-isolation`, see docs/arquitetura-css.md). The
 * wrapper is added around the mount point rather than expected in the PHP markup, so a page only has
 * to print an empty `<div id>`.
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
	setup?.(app);
	app.mount(container);

	return app;
}
