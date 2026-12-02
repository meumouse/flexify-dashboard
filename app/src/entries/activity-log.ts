import '@/apps/css/activity-log.css';

import { createRouter, createWebHashHistory } from 'vue-router';
import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import ActivityApp from '@/modules/activity/ActivityApp.vue';
import { routes } from '@/modules/activity/routes';

// The screen's own tag first, so a payload the PHP adds to it later is part of the boot data.
bootData('#fd-activity-log-script');

mountScreen('fd-activity-log-page', ActivityApp, { setup: (app) => app.use(createRouter({ history: createWebHashHistory(), routes })) });
