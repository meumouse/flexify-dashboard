import '@/apps/css/database.css';

import { createRouter, createWebHashHistory } from 'vue-router';
import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import DatabaseApp from '@/modules/database/DatabaseApp.vue';
import { routes } from '@/modules/database/routes';

// The screen's own tag first, so a payload the PHP adds to it later is part of the boot data.
bootData('#fd-database-script');

mountScreen('fd-database-page', DatabaseApp, { setup: (app) => app.use(createRouter({ history: createWebHashHistory(), routes })) });
