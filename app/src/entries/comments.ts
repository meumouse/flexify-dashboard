import '@/apps/css/comments.css';

import { createRouter, createWebHashHistory } from 'vue-router';
import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import CommentsPage from '@/modules/comments/CommentsPage.vue';
import { routes } from '@/modules/comments/routes';

// The page tag is read first: the boot data is read once, and whoever asks first decides which tags.
bootData('#fd-comments-script');

mountScreen('fd-comments-page', CommentsPage, { setup: (app) => app.use(createRouter({ history: createWebHashHistory(), routes })) });
