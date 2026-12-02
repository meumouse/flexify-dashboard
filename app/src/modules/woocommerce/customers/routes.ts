import type { RouteRecordRaw } from 'vue-router';
import CustomersList from './CustomersList.vue';

/** Routes of the customers screen, in the address hash of `admin.php?page=wc-admin&path=/customers`. */
export const routes: RouteRecordRaw[] = [
	{ path: '/', component: CustomersList },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
