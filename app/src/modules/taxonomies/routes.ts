import type { RouteRecordRaw } from 'vue-router';
import TermsList from './TermsList.vue';

/**
 * Routes of a taxonomy's terms, in the address hash. The list is always on screen; `#/new` and
 * `#/term/12` open the dialog over it, which is where WordPress's own `term.php` links land.
 */
export const routes: RouteRecordRaw[] = [
	{ path: '/', name: 'list', component: TermsList },
	{ path: '/new', name: 'new', component: TermsList },
	{ path: '/term/:id(\\d+)', name: 'term', component: TermsList },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
