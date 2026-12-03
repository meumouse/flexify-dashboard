import '@/apps/css/menu-creator.css';

import { createRouter, createWebHashHistory } from 'vue-router';
import { bootData } from '@/core/boot';
import { mountScreen, type ScreenOptions } from '@/core/mount';
import MenusPage from '@/modules/menus/MenusPage.vue';
import { menuRoutes } from '@/modules/menus/routes';

/**
 * Mount the screen on the element the PHP page printed, or the one the shell made for it.
 *
 * @param options What the shell shares with a screen it hosts; empty when the page loaded the screen itself.
 * @returns The app, or `null` when the mount point is not on the page.
 */
export function mount(options: ScreenOptions = {}) {
	// The screen's own tag, so the payload the PHP prints on it is part of the boot data.
	bootData('#fd-menu-creator-script');

	return mountScreen('fd-menu-creator-app', MenusPage, {
		...options,
		setup: (app) => app.use(createRouter({ history: createWebHashHistory(), routes: menuRoutes })),
	});
}
