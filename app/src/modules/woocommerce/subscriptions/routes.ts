import type { RouteRecordRaw } from 'vue-router';
import SubscriptionsList from './SubscriptionsList.vue';

/** Routes of the subscriptions screen, in the address hash of `admin.php?page=wc-orders--shop_subscription`. */
export const routes: RouteRecordRaw[] = [
	{ path: '/', component: SubscriptionsList },
	{ path: '/new', component: () => import('./SubscriptionEditor.vue') },
	{ path: '/plans', component: () => import('./PlansView.vue') },
	// The backslash is doubled: in a plain string "\d" is just "d", and no numeric id would match.
	{ path: '/subscription/:id(\\d+)', component: () => import('./SubscriptionDetails.vue') },
	{ path: '/subscription/:id(\\d+)/edit', component: () => import('./SubscriptionEditor.vue') },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
