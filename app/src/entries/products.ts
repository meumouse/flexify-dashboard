import '@/apps/css/products.css';

import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import ProductsPage from '@/modules/woocommerce/products/ProductsPage.vue';
import { routes } from '@/modules/woocommerce/products/routes';
import { createWooRouter } from '@/modules/woocommerce/router';
import { WOO_SCRIPT } from '@/modules/woocommerce/store';

// The page tag is read first: the boot data is read once, and whoever asks first decides which tags.
bootData(WOO_SCRIPT);

mountScreen('fd-products-page', ProductsPage, { setup: (app) => app.use(createWooRouter(routes)) });
