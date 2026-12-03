import '@/apps/css/users.css';

import { createRouter, createWebHashHistory } from 'vue-router';
import { bootData } from '@/core/boot';
import { mountScreen, type ScreenOptions } from '@/core/mount';
import UsersApp from '@/modules/users/UsersApp.vue';
import { profileRoutes, routes } from '@/modules/users/routes';
import { usersScreen } from '@/modules/users/screen';

/**
 * Mount the screen on the element the PHP page printed, or the one the shell made for it.
 *
 * @param options What the shell shares with a screen it hosts; empty when the page loaded the screen itself.
 * @returns The app, or `null` when the mount point is not on the page.
 */
export function mount(options: ScreenOptions = {}) {
	// The screen's own tag, so the payload the PHP prints on it is part of the boot data.
	bootData('#fd-users-script');

	const screen = usersScreen();

	return mountScreen('fd-users-page', UsersApp, {
		...options,
		setup: (app) => app.use(createRouter({ history: createWebHashHistory(), routes: screen.profile ? profileRoutes(screen.me) : routes })),
	});
}
