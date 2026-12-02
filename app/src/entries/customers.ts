import '@/apps/css/customers.css';

import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import CustomersPage from '@/modules/woocommerce/customers/CustomersPage.vue';
import { routes } from '@/modules/woocommerce/customers/routes';
import { createWooRouter } from '@/modules/woocommerce/router';
import { WOO_SCRIPT } from '@/modules/woocommerce/store';

// The page tag is read first: the boot data is read once, and whoever asks first decides which tags.
bootData(WOO_SCRIPT);

mountScreen('fd-customers-page', CustomersPage, { setup: (app) => app.use(createWooRouter(routes)) });
