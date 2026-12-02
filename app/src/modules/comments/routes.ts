import type { RouteRecordRaw } from 'vue-router';
import CommentsList from './CommentsList.vue';

/**
 * Routes of the comments screen, in the address hash (`#/comment/12`), the paths the React screen
 * used. One comment loads on demand: most visits only moderate from the list.
 */
export const routes: RouteRecordRaw[] = [
	{ path: '/', component: CommentsList },
	{ path: '/comment/:id(\\d+)', component: () => import('./CommentDetails.vue') },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
