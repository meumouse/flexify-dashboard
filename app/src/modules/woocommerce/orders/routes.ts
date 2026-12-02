import type { RouteRecordRaw } from 'vue-router';
import OrdersList from './OrdersList.vue';

/**
 * Routes of the orders screen, in the address hash, the paths the React screen used and the PHP
 * redirects to (`admin.php?page=wc-orders#/order/123`, `#/new`). The details, the editor and the
 * printed sheet load on demand: the list is what opens first on almost every visit.
 */
export const routes: RouteRecordRaw[] = [
	{ path: '/', component: OrdersList },
	{ path: '/new', component: () => import('./OrderEditor.vue') },
	// The backslashes are doubled: in a plain string "\d" is just "d", and no numeric id would match.
	{ path: '/order/:id(\\d+)', component: () => import('./OrderDetails.vue') },
	{ path: '/order/:id(\\d+)/edit', component: () => import('./OrderEditor.vue') },
	{ path: '/order/:id(\\d+)/print', component: () => import('./OrderPrint.vue') },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
