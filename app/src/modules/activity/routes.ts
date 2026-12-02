import type { RouteRecordRaw } from 'vue-router';
import ActivityList from './ActivityList.vue';

/** Routes of the activity log, in the address hash (`#/entry/12`). One entry loads on demand. */
export const routes: RouteRecordRaw[] = [
	{ path: '/', component: ActivityList },
	{ path: '/entry/:id', component: () => import('./ActivityDetails.vue') },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
