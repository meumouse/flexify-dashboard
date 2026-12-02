import '@/apps/css/users.css';

import { createRouter, createWebHashHistory } from 'vue-router';
import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import UsersApp from '@/modules/users/UsersApp.vue';
import { routes } from '@/modules/users/routes';

// The screen's own tag first, so a payload the PHP adds to it later is part of the boot data.
bootData('#fd-users-script');

mountScreen('fd-users-page', UsersApp, { setup: (app) => app.use(createRouter({ history: createWebHashHistory(), routes })) });
