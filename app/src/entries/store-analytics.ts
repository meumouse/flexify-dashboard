import '@/apps/css/store-analytics.css';

import { bootData } from '@/core/boot';
import { __ } from '@/core/i18n';
import { mountScreen } from '@/core/mount';
import AnalyticsApp from '@/modules/woocommerce/analytics/AnalyticsApp.vue';
import { analyticsBoot, routeOfPath } from '@/modules/woocommerce/analytics/boot';
import { routes } from '@/modules/woocommerce/analytics/routes';
import { createWooRouter } from '@/modules/woocommerce/router';
import { WOO_SCRIPT } from '@/modules/woocommerce/store';
import { reportDefinitions } from '@/shared/woo/reports';

// The page tag is read first: the boot data is read once, and whoever asks first decides which tags.
bootData(WOO_SCRIPT);

// WooCommerce's address names the page in its query (`path`, `tab`); a hash of our own wins, so a
// reload stays where it was. Written before the router starts, which reads the hash once.
if (!window.location.hash || window.location.hash === '#/') {
	window.history.replaceState(window.history.state, '', `#${routeOfPath(analyticsBoot().path, reportDefinitions(__).map((report) => report.key))}`);
}

mountScreen('fd-analytics-page', AnalyticsApp, { setup: (app) => app.use(createWooRouter(routes)) });
