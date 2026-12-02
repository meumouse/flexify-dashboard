// The settings schema is plain shared JavaScript that translates through a global while it is being
// evaluated, so the globals go in first.
import '@/core/globals';

import '@/apps/css/settings.css';

import { createRouter, createWebHashHistory } from 'vue-router';
import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import SettingsPage from '@/modules/settings/SettingsPage.vue';
import { settingsRoutes } from '@/modules/settings/routes';

// Read once with the screen's own tag, so whatever the page prints on it joins the boot data.
bootData('#fd-settings-script');

mountScreen('fd-settings-app', SettingsPage, {
	setup: (app) => app.use(createRouter({ history: createWebHashHistory(), routes: settingsRoutes })),
});
