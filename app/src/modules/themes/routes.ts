import type { RouteRecordRaw } from 'vue-router';
import ThemesList from './ThemesList.vue';

/** One screen with two tabs in the address hash: the installed themes, and `#/add` for new ones. */
export const routes: RouteRecordRaw[] = [
	{ path: '/', name: 'installed', component: ThemesList },
	{ path: '/add', name: 'add', component: ThemesList },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
