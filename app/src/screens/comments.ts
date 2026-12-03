import '@/apps/css/comments.css';

import { createRouter, createWebHashHistory } from 'vue-router';
import { bootData } from '@/core/boot';
import { mountScreen, type ScreenOptions } from '@/core/mount';
import CommentsPage from '@/modules/comments/CommentsPage.vue';
import { routes } from '@/modules/comments/routes';

/**
 * Mount the screen on the element the PHP page printed, or the one the shell made for it.
 *
 * @param options What the shell shares with a screen it hosts; empty when the page loaded the screen itself.
 * @returns The app, or `null` when the mount point is not on the page.
 */
export function mount(options: ScreenOptions = {}) {
	// The screen's own tag, so the payload the PHP prints on it is part of the boot data.
	bootData('#fd-comments-script');

	return mountScreen('fd-comments-page', CommentsPage, { ...options, setup: (app) => app.use(createRouter({ history: createWebHashHistory(), routes })) });
}
