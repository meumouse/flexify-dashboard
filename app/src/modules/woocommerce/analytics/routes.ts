import type { RouteRecordRaw } from 'vue-router';
import OverviewView from './OverviewView.vue';

/** Routes of the analytics screen, in the address hash of `admin.php?page=wc-admin&path=/analytics/…`. */
export const routes: RouteRecordRaw[] = [
	{ path: '/', component: OverviewView },
	{ path: '/report/:report', component: () => import('./ReportView.vue') },
	{ path: '/settings', component: () => import('./AnalyticsSettingsView.vue') },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
