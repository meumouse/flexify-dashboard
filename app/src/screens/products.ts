import '@/apps/css/products.css';

import { bootData } from '@/core/boot';
import { mountScreen, type ScreenOptions } from '@/core/mount';
import ProductsPage from '@/modules/woocommerce/products/ProductsPage.vue';
import { routes } from '@/modules/woocommerce/products/routes';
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

	return mountScreen('fd-products-page', ProductsPage, { ...options, setup: (app) => app.use(createWooRouter(routes)) });
}
