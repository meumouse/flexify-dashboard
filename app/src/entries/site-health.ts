import '@/apps/css/site-health.css';

import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import SiteHealthApp from '@/modules/site-health/SiteHealthApp.vue';

bootData();

mountScreen('fd-site-health-page', SiteHealthApp);
