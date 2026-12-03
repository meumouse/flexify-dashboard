import '@/apps/css/store-nav.css';

import { mountScreen } from '@/core/mount';
import StoreNav from '@/modules/woocommerce/components/StoreNav.vue';

// On the store pages the panel does not draw (an extension's): the store navigation above them.
mountScreen('fd-store-nav', StoreNav, { screen: false });
