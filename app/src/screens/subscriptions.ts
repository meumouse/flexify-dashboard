import '@/apps/css/subscriptions.css';

import { bootData } from '@/core/boot';
import { mountScreen, type ScreenOptions } from '@/core/mount';
import SubscriptionsPage from '@/modules/woocommerce/subscriptions/SubscriptionsPage.vue';
import { routes } from '@/modules/woocommerce/subscriptions/routes';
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

	return mountScreen('fd-subscriptions-page', SubscriptionsPage, { ...options, setup: (app) => app.use(createWooRouter(routes)) });
}
