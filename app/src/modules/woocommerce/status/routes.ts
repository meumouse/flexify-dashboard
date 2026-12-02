import type { RouteRecordRaw } from 'vue-router';
import SystemStatusView from './SystemStatusView.vue';

/** Routes of the status screen, in the address hash of `admin.php?page=wc-status`. */
export const routes: RouteRecordRaw[] = [
	{ path: '/', component: SystemStatusView },
	{ path: '/tools', component: () => import('./ToolsView.vue') },
	{ path: '/logs', component: () => import('./LogsView.vue') },
	{ path: '/scheduled-actions', component: () => import('./ScheduledActionsView.vue') },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
