import '@/apps/css/themes.css';

import { createRouter, createWebHashHistory } from 'vue-router';
import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import ThemesApp from '@/modules/themes/ThemesApp.vue';
import { routes } from '@/modules/themes/routes';

bootData();

mountScreen('fd-themes-page', ThemesApp, { setup: (app) => app.use(createRouter({ history: createWebHashHistory(), routes })) });
