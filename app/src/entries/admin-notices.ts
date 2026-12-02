import '@/apps/css/admin-notices.css';

import { createRouter, createWebHashHistory } from 'vue-router';
import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import NoticesApp from '@/modules/notices/NoticesApp.vue';
import { routes } from '@/modules/notices/routes';

// The screen's own tag first, so a payload the PHP adds to it later is part of the boot data.
bootData('#fd-admin-notices-script');

mountScreen('flexify-dashboard-admin-notices-app', NoticesApp, { setup: (app) => app.use(createRouter({ history: createWebHashHistory(), routes })) });
