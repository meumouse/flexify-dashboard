import '@/apps/css/store-home.css';

import { bootData } from '@/core/boot';
import { mountScreen, type ScreenOptions } from '@/core/mount';
import { homeBoot, routeOfHomePath } from '@/modules/woocommerce/home/boot';
import HomeApp from '@/modules/woocommerce/home/HomeApp.vue';
import { routes } from '@/modules/woocommerce/home/routes';
import { createWooRouter } from '@/modules/woocommerce/router';
import { WOO_SCRIPT } from '@/modules/woocommerce/store';

/**
 * Mount the screen on the element the PHP page printed, or the one the shell made for it.
 *
 * @param options What the shell shares with a screen it hosts; empty when the page loaded the screen itself.
 * @returns The app, or `null` when the mount point is not on the page.
 */
export function mount(options: ScreenOptions = {}) {
	// The screen's own tag, so the payload the PHP prints on it is part of the boot data.
	bootData(WOO_SCRIPT);

	// WooCommerce's address names the page in `path`; a hash of our own wins, so a reload stays where it
	// was. Written before the router starts, which reads the hash once.
	if (!window.location.hash || window.location.hash === '#/') {
		window.history.replaceState(window.history.state, '', `#${routeOfHomePath(homeBoot().path)}`);
	}

	return mountScreen('fd-store-home-page', HomeApp, { ...options, setup: (app) => app.use(createWooRouter(routes)) });
}
