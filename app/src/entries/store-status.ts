import '@/apps/css/store-status.css';

import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import { statusBoot } from '@/modules/woocommerce/status/boot';
import { routes } from '@/modules/woocommerce/status/routes';
import StatusApp from '@/modules/woocommerce/status/StatusApp.vue';
import { createWooRouter } from '@/modules/woocommerce/router';
import { WOO_SCRIPT } from '@/modules/woocommerce/store';

// The page tag is read first: the boot data is read once, and whoever asks first decides which tags.
bootData(WOO_SCRIPT);

// WooCommerce's address names the page in its query (`path`, `tab`); a hash of our own wins, so a
// reload stays where it was. Written before the router starts, which reads the hash once.
if (!window.location.hash || window.location.hash === '#/') {
	window.history.replaceState(window.history.state, '', `#${statusBoot().route}`);
}

mountScreen('fd-status-page', StatusApp, { setup: (app) => app.use(createWooRouter(routes)) });
