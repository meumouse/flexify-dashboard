import '@/apps/css/menu-creator.css';

import { createRouter, createWebHashHistory } from 'vue-router';
import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import MenusPage from '@/modules/menus/MenusPage.vue';
import { menuRoutes } from '@/modules/menus/routes';

// Read once with the screen's own tag, so whatever the page prints on it joins the boot data.
bootData('#fd-menu-creator-script');

mountScreen('fd-menu-creator-app', MenusPage, {
	setup: (app) => app.use(createRouter({ history: createWebHashHistory(), routes: menuRoutes })),
});
