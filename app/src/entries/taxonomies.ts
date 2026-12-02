import '@/apps/css/taxonomies.css';

import { createRouter, createWebHashHistory } from 'vue-router';
import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import TaxonomyApp from '@/modules/taxonomies/TaxonomyApp.vue';
import { routes } from '@/modules/taxonomies/routes';

bootData();

mountScreen('fd-taxonomies-page', TaxonomyApp, { setup: (app) => app.use(createRouter({ history: createWebHashHistory(), routes })) });
