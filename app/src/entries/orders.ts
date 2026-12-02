import '@/apps/css/orders.css';

import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import OrdersPage from '@/modules/woocommerce/orders/OrdersPage.vue';
import { routes } from '@/modules/woocommerce/orders/routes';
import { createWooRouter } from '@/modules/woocommerce/router';
import { WOO_SCRIPT } from '@/modules/woocommerce/store';

// The page tag is read first: the boot data is read once, and whoever asks first decides which tags.
bootData(WOO_SCRIPT);

mountScreen('fd-orders-page', OrdersPage, { setup: (app) => app.use(createWooRouter(routes)) });
