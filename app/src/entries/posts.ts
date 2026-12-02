import '@/apps/css/posts.css';

import { createRouter, createWebHashHistory } from 'vue-router';
import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import PostsPage from '@/modules/posts/PostsPage.vue';
import { routes } from '@/modules/posts/routes';
import { PAGE_TAG } from '@/modules/posts/screen';

// The page tag is read first: the boot data is read once, and whoever asks first decides which tags.
bootData(PAGE_TAG);

mountScreen('fd-posts-page', PostsPage, { setup: (app) => app.use(createRouter({ history: createWebHashHistory(), routes })) });
