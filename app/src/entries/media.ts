import '@/apps/css/media.css';

import { createRouter, createWebHashHistory } from 'vue-router';
import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import MediaPage from '@/modules/media/MediaPage.vue';
import { routes } from '@/modules/media/routes';

// The page tag is read first: the boot data is read once, and whoever asks first decides which tags.
bootData('#fd-media-script');

mountScreen('fd-media-page', MediaPage, { setup: (app) => app.use(createRouter({ history: createWebHashHistory(), routes })) });
