import type { RouteRecordRaw } from 'vue-router';
import HomeView from './HomeView.vue';

/** Routes of the store home screen, in the address hash of `admin.php?page=wc-admin`. */
export const routes: RouteRecordRaw[] = [
	{ path: '/', component: HomeView },
	{ path: '/marketing', component: () => import('./MarketingView.vue') },
	{ path: '/extensions', component: () => import('./ExtensionsView.vue') },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
