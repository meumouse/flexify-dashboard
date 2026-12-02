import type { RouteRecordRaw } from 'vue-router';
import UsersList from './UsersList.vue';

/**
 * Routes of the users screen, in the address hash (`#/user/12`), the same ones the React screen
 * had. One user's page loads on demand, since most visits only look at the list.
 */
export const routes: RouteRecordRaw[] = [
	{ path: '/', component: UsersList },
	{ path: '/user/:id', component: () => import('./UserDetails.vue') },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
