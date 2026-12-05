import type { RouteRecordRaw } from 'vue-router';
import UsersList from './UsersList.vue';

/**
 * Routes of the users screen, in the address hash (`#/user/12`), the same ones the React screen
 * had. One user's page loads on demand, since most visits only look at the list.
 */
export const routes: RouteRecordRaw[] = [
	{ path: '/', name: 'list', component: UsersList },
	// The list with the "Add user" dialog open: where `user-new.php` lands.
	{ path: '/new', name: 'new', component: UsersList },
	{ path: '/user/:id', component: () => import('./UserDetails.vue') },
	// Which fields a profile has: a setting of the site, kept next to the people it describes.
	{ path: '/fields', component: () => import('./ProfileFieldsManager.vue') },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];

/**
 * Routes of `profile.php`: one user, the current one, and no list behind them — whoever is here may
 * not be allowed to see the list at all.
 *
 * @param me Id of the current user.
 */
export function profileRoutes(me: number): RouteRecordRaw[] {
	return [
		{ path: '/user/:id', component: () => import('./UserDetails.vue') },
		{ path: '/:pathMatch(.*)*', redirect: `/user/${me}` },
	];
}
