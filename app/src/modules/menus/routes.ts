import type { RouteRecordRaw } from 'vue-router';
import MenusList from './MenusList.vue';

/**
 * The routes of the menu builder, on hash history: the list (`#/?search=…&page=2`) and one menu
 * (`#/menu/12`). The editor loads on demand; most visits only look at the list.
 */
export const menuRoutes: RouteRecordRaw[] = [
	{ path: '/', component: MenusList },
	{ path: '/menu/:id', component: () => import('./MenuEditor.vue') },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
