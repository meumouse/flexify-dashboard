import '@/apps/css/site-settings.css';

import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import SiteSettingsApp from '@/modules/site-settings/SiteSettingsApp.vue';

bootData();

mountScreen('fd-site-settings-page', SiteSettingsApp);
