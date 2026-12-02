import type { RouteRecordRaw } from 'vue-router';
import RolesList from './RolesList.vue';

/** Routes of the role editor, in the address hash (`#/role/editor`). One role loads on demand. */
export const routes: RouteRecordRaw[] = [
	{ path: '/', component: RolesList },
	{ path: '/role/:slug', component: () => import('./RoleDetails.vue') },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
