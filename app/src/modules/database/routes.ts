import type { RouteRecordRaw } from 'vue-router';
import DatabaseExplorer from './DatabaseExplorer.vue';

/** One view, with the table, tab and page in the address hash (`#/?table=wp_options`), as the React screen had them. */
export const routes: RouteRecordRaw[] = [
	{ path: '/', component: DatabaseExplorer },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
