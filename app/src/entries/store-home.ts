import '@/apps/css/store-home.css';

import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import { homeBoot, routeOfHomePath } from '@/modules/woocommerce/home/boot';
import HomeApp from '@/modules/woocommerce/home/HomeApp.vue';
import { routes } from '@/modules/woocommerce/home/routes';
import { createWooRouter } from '@/modules/woocommerce/router';
import { WOO_SCRIPT } from '@/modules/woocommerce/store';

// The page tag is read first: the boot data is read once, and whoever asks first decides which tags.
bootData(WOO_SCRIPT);

// WooCommerce's address names the page in `path`; a hash of our own wins, so a reload stays where it
// was. Written before the router starts, which reads the hash once.
if (!window.location.hash || window.location.hash === '#/') {
	window.history.replaceState(window.history.state, '', `#${routeOfHomePath(homeBoot().path)}`);
}

mountScreen('fd-store-home-page', HomeApp, { setup: (app) => app.use(createWooRouter(routes)) });
