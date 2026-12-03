import '@/apps/css/taxonomies.css';

import { createRouter, createWebHashHistory } from 'vue-router';
import { mountScreen, type ScreenOptions } from '@/core/mount';
import TaxonomyApp from '@/modules/taxonomies/TaxonomyApp.vue';
import { routes } from '@/modules/taxonomies/routes';

/**
 * Mount the screen on the element the PHP page printed, or the one the shell made for it.
 *
 * @param options What the shell shares with a screen it hosts; empty when the page loaded the screen itself.
 * @returns The app, or `null` when the mount point is not on the page.
 */
export function mount(options: ScreenOptions = {}) {
	return mountScreen('fd-taxonomies-page', TaxonomyApp, { ...options, setup: (app) => app.use(createRouter({ history: createWebHashHistory(), routes })) });
}
