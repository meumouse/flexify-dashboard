import type { RouteRecordRaw } from 'vue-router';
import PostsList from './PostsList.vue';

/** Routes of the posts screen, in the address hash. */
export const routes: RouteRecordRaw[] = [
	{ path: '/', component: PostsList },
	// Loaded on demand: most visits never compare versions.
	{ path: '/revisions/:id(\\d+)', component: () => import('./PostRevisions.vue') },
	// The editor brings the rich text library with it: only who writes pays for it.
	{ path: '/new', component: () => import('./editor/PostEditor.vue') },
	{ path: '/edit/:id(\\d+)', component: () => import('./editor/PostEditor.vue') },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
