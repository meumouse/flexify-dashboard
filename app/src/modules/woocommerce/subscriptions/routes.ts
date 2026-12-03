import type { RouteRecordRaw } from 'vue-router';
import SubscriptionsList from './SubscriptionsList.vue';

/** Routes of the subscriptions screen, in the address hash of `admin.php?page=wc-orders--shop_subscription`. */
export const routes: RouteRecordRaw[] = [
	{ path: '/', component: SubscriptionsList },
	// The backslash is doubled: in a plain string "\d" is just "d", and no numeric id would match.
	{ path: '/subscription/:id(\d+)', component: () => import('./SubscriptionDetails.vue') },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
