import type { RouteRecordRaw } from 'vue-router';
import PostsList from './PostsList.vue';

/** Routes of the posts screen, in the address hash. */
export const routes: RouteRecordRaw[] = [
	{ path: '/', component: PostsList },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
