import type { RouteRecordRaw } from 'vue-router';
import CustomersList from './CustomersList.vue';

/** Routes of the customers screen, in the address hash of `admin.php?page=wc-admin&path=/customers`. */
export const routes: RouteRecordRaw[] = [
	{ path: '/', component: CustomersList },
	{ path: '/new', component: () => import('./CustomerView.vue') },
	// A registered customer by user id, a guest by the customers report's own id. The backslash is
	// doubled: in a plain string "\d" is just "d", and no numeric id would match.
	{ path: '/:kind(user|guest)/:id(\\d+)', component: () => import('./CustomerView.vue') },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
