import type { RouteRecordRaw } from 'vue-router';
import PluginsList from './PluginsList.vue';

/** One view, with the filters in the address hash (`#/?view=updates`), as the React screen had them. */
export const routes: RouteRecordRaw[] = [
	{ path: '/', component: PluginsList },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
