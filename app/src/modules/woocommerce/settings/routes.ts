import type { RouteRecordRaw } from 'vue-router';
import SchemaView from './SchemaView.vue';

/**
 * The routes of each kind of section; the PHP chooses the view (`StoreSettings::get_view()`). Most
 * views are one page.
 */
const VIEWS: Record<string, RouteRecordRaw[]> = {
	'site-visibility': [{ path: '/', component: () => import('./SiteVisibilityView.vue') }],
};

/**
 * Routes of the settings screen for the view the page was printed for.
 *
 * @param view `schema` or the name of a view of its own.
 */
export function settingsRoutes(view: string): RouteRecordRaw[] {
	return [...(VIEWS[view] ?? [{ path: '/', component: SchemaView }]), { path: '/:pathMatch(.*)*', redirect: '/' }];
}
