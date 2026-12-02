import type { RouteRecordRaw } from 'vue-router';
import MediaLibrary from './MediaLibrary.vue';

/**
 * Routes of the media screen, in the address hash, the paths the React screen used. One file and the
 * image editor load on demand; the editor in particular carries the whole filter pipeline, which a
 * visit that only browses never needs.
 */
export const routes: RouteRecordRaw[] = [
	{ path: '/', component: MediaLibrary },
	{ path: '/file/:id(\\d+)', component: () => import('./MediaDetails.vue') },
	{ path: '/file/:id(\\d+)/edit', component: () => import('./MediaEditScreen.vue') },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
