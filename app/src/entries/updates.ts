import '@/apps/css/updates.css';

import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import UpdatesApp from '@/modules/updates/UpdatesApp.vue';

bootData();

mountScreen('fd-updates-page', UpdatesApp);
