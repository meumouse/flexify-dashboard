import '@/apps/css/database.css';

import { createRouter, createWebHashHistory } from 'vue-router';
import { bootData } from '@/core/boot';
import { mountScreen, type ScreenOptions } from '@/core/mount';
import DatabaseApp from '@/modules/database/DatabaseApp.vue';
import { routes } from '@/modules/database/routes';

/**
 * Mount the screen on the element the PHP page printed, or the one the shell made for it.
 *
 * @param options What the shell shares with a screen it hosts; empty when the page loaded the screen itself.
 * @returns The app, or `null` when the mount point is not on the page.
 */
export function mount(options: ScreenOptions = {}) {
	// The screen's own tag, so the payload the PHP prints on it is part of the boot data.
	bootData('#fd-database-script');

	return mountScreen('fd-database-page', DatabaseApp, { ...options, setup: (app) => app.use(createRouter({ history: createWebHashHistory(), routes })) });
}
