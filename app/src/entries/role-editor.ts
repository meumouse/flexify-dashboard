import '@/apps/css/role-editor.css';

import { createRouter, createWebHashHistory } from 'vue-router';
import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import RolesApp from '@/modules/roles/RolesApp.vue';
import { routes } from '@/modules/roles/routes';

// The screen's own tag first, so a payload the PHP adds to it later is part of the boot data.
bootData('#fd-role-editor-script');

mountScreen('fd-role-editor-page', RolesApp, { setup: (app) => app.use(createRouter({ history: createWebHashHistory(), routes })) });
