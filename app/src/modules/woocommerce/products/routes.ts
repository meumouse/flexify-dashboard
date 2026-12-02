import type { RouteRecordRaw } from 'vue-router';
import ProductsList from './ProductsList.vue';

/**
 * Routes of the products screen, in the address hash, the paths the React screen used and the PHP
 * redirects to (`edit.php?post_type=product#/product/45`, `#/new`). Everything but the list loads on
 * demand: most visits only ever open the list.
 */
export const routes: RouteRecordRaw[] = [
	{ path: '/', component: ProductsList },
	{ path: '/new', component: () => import('./editor/ProductEditor.vue') },
	// The backslash is doubled: in a plain string "\d" is just "d", and no numeric id would match.
	{ path: '/product/:id(\\d+)', component: () => import('./editor/ProductEditor.vue') },
	{ path: '/categories', component: () => import('./CategoriesView.vue') },
	{ path: '/tags', component: () => import('./TagsView.vue') },
	{ path: '/brands', component: () => import('./CategoriesView.vue'), props: { taxonomy: 'brands' } },
	{ path: '/reviews', component: () => import('./ReviewsView.vue') },
	{ path: '/stock', component: () => import('./StockView.vue') },
	{ path: '/import', component: () => import('./ImportView.vue') },
	{ path: '/export', component: () => import('./ExportView.vue') },
	{ path: '/attributes', component: () => import('./AttributesView.vue') },
	{ path: '/coupons', component: () => import('./CouponsView.vue') },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
