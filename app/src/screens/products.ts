import '@/apps/css/products.css';

import { bootData, bootJson } from '@/core/boot';
import { mountScreen, type ScreenOptions } from '@/core/mount';
import ProductsPage from '@/modules/woocommerce/products/ProductsPage.vue';
import { productRoutes } from '@/modules/woocommerce/products/routes';
import { createWooRouter } from '@/modules/woocommerce/router';
import { WOO_SCRIPT } from '@/modules/woocommerce/store';
import type { StoreData } from '@/shared/woo/types';

/**
 * Mount the screen on the element the PHP page printed, or the one the shell made for it.
 *
 * @param options What the shell shares with a screen it hosts; empty when the page loaded the screen itself.
 * @returns The app, or `null` when the mount point is not on the page.
 */
export function mount(options: ScreenOptions = {}) {
	// The screen's own tag, so the payload the PHP prints on it is part of the boot data.
	const store = bootData(WOO_SCRIPT).page.woocommerce as Partial<StoreData> | undefined;
	// The address decides what the screen is: the products list, or the catalog view WooCommerce
	// registered that address for.
	const { view } = bootJson<{ view?: string }>('fd-products-page-data', {});
	const routes = productRoutes(view, store?.urls);

	return mountScreen('fd-products-page', ProductsPage, { ...options, setup: (app) => app.use(createWooRouter(routes)) });
}
