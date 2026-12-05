import type { RouteRecordRaw } from 'vue-router';
import type { StoreUrls } from '@/shared/woo/types';
import ProductsList from './ProductsList.vue';

/**
 * A catalog view that lives at the address WooCommerce registers for it (`edit-tags.php?taxonomy=
 * product_cat…`, `edit.php?post_type=shop_coupon`…), so the item WordPress put in the menu is its
 * link. The PHP page names the view of the address it answers (`ProductsPage::get_boot_json()`).
 */
export type CatalogView = 'categories' | 'tags' | 'brands' | 'attributes' | 'reviews' | 'coupons' | 'import' | 'export';

/** What each view draws, and which of the store's addresses is its own. */
const VIEWS: Record<CatalogView, { url: keyof StoreUrls; route: Omit<RouteRecordRaw, 'path'> }> = {
	categories: { url: 'product_categories', route: { component: () => import('./CategoriesView.vue') } },
	tags: { url: 'product_tags', route: { component: () => import('./TagsView.vue') } },
	brands: { url: 'product_brands', route: { component: () => import('./CategoriesView.vue'), props: { taxonomy: 'brands' } } },
	attributes: { url: 'product_attributes', route: { component: () => import('./AttributesView.vue') } },
	reviews: { url: 'product_reviews', route: { component: () => import('./ReviewsView.vue') } },
	coupons: { url: 'coupons', route: { component: () => import('./CouponsView.vue') } },
	import: { url: 'product_import', route: { component: () => import('./ImportView.vue') } },
	export: { url: 'product_export', route: { component: () => import('./ExportView.vue') } },
};

const isCatalogView = (view: string): view is CatalogView => view in VIEWS;

/**
 * Where a view used to live, as a route of the products address (`edit.php?post_type=product
 * #/reviews?status=hold`): the same view at its own address, with the filters it carried.
 *
 * @param url The view's address.
 * @param fullPath The route that was asked for, e.g. `/reviews?status=hold`.
 */
export function movedAddress(url: string, fullPath: string): string {
	const query = fullPath.includes('?') ? fullPath.slice(fullPath.indexOf('?')) : '';

	return query ? `${url}#/${query}` : url;
}

/**
 * Routes of the products screen, in the address hash.
 *
 * At the products address they are the paths the PHP redirects to (`#/product/45`, `#/new`) and the
 * stock report, which WooCommerce has no address for. At the address of a catalog view the view is
 * the whole screen. Everything but the list loads on demand: most visits only ever open the list.
 *
 * @param view The view the address stands for; empty at the products address.
 * @param urls The store's addresses, to send a view's old route to where it lives now.
 * @param leave How to load another document (default: replace the current one).
 */
export function productRoutes(view = '', urls: StoreUrls = {}, leave: (address: string) => void = (address) => window.location.replace(address)): RouteRecordRaw[] {
	if (isCatalogView(view)) {
		return [{ path: '/', ...VIEWS[view].route } as RouteRecordRaw, { path: '/:pathMatch(.*)*', redirect: '/' }];
	}

	const moved = (Object.keys(VIEWS) as CatalogView[]).map((name): RouteRecordRaw => {
		const url = urls[VIEWS[name].url];

		return {
			path: `/${name}`,
			// Never drawn: the guard leaves for the view's address, or falls back to the list.
			component: ProductsList,
			// A link or a bookmark from before the views had addresses of their own.
			beforeEnter: (to) => {
				if (!url) {
					return '/';
				}

				leave(movedAddress(url, to.fullPath));

				return false;
			},
		};
	});

	return [
		{ path: '/', component: ProductsList },
		{ path: '/new', component: () => import('./editor/ProductEditor.vue') },
		// The backslash is doubled: in a plain string "\d" is just "d", and no numeric id would match.
		{ path: '/product/:id(\\d+)', component: () => import('./editor/ProductEditor.vue') },
		{ path: '/stock', component: () => import('./StockView.vue') },
		...moved,
		{ path: '/:pathMatch(.*)*', redirect: '/' },
	];
}
