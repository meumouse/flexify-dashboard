import type { RouteRecordRaw } from 'vue-router';
import SettingsScreen from './SettingsScreen.vue';

/** The routes of the settings screen, on hash history: `#/?category=menu&search=logo`. */
export const settingsRoutes: RouteRecordRaw[] = [
	{ path: '/', component: SettingsScreen },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
