import '@/apps/css/plugins.css';

import { createRouter, createWebHashHistory } from 'vue-router';
import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import PluginsApp from '@/modules/plugins/PluginsApp.vue';
import { routes } from '@/modules/plugins/routes';

// The screen's own tag first, so a payload the PHP adds to it later is part of the boot data.
bootData('#fd-plugins-script');

mountScreen('fd-plugins-page', PluginsApp, { setup: (app) => app.use(createRouter({ history: createWebHashHistory(), routes })) });
