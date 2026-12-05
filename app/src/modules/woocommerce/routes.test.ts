import { createMemoryHistory, createRouter, type RouteRecordRaw } from 'vue-router';
import { describe, expect, it, vi } from 'vitest';
import { routes as orderRoutes } from './orders/routes';
import { movedAddress, productRoutes as routesOfProducts } from './products/routes';
import { routes as subscriptionRoutes } from './subscriptions/routes';

/** Where a path ends up once the router has matched it (and followed any redirect). */
async function land(routes: RouteRecordRaw[], path: string): Promise<{ path: string; id: unknown }> {
	const router = createRouter({ history: createMemoryHistory(), routes });

	await router.push(path);

	return { path: router.currentRoute.value.path, id: router.currentRoute.value.params.id };
}

const productRoutes = routesOfProducts();

describe('WooCommerce routes', () => {
	it('open an order, its editor and its print sheet by numeric id', async () => {
		expect(await land(orderRoutes, '/order/3497')).toEqual({ path: '/order/3497', id: '3497' });
		expect(await land(orderRoutes, '/order/3497/edit')).toEqual({ path: '/order/3497/edit', id: '3497' });
		expect(await land(orderRoutes, '/order/3497/print')).toEqual({ path: '/order/3497/print', id: '3497' });
	});

	it('open a product by numeric id', async () => {
		expect(await land(productRoutes, '/product/3505')).toEqual({ path: '/product/3505', id: '3505' });
	});

	it('open a subscription and its editor by numeric id', async () => {
		expect(await land(subscriptionRoutes, '/subscription/3512')).toEqual({ path: '/subscription/3512', id: '3512' });
		expect(await land(subscriptionRoutes, '/subscription/3512/edit')).toEqual({ path: '/subscription/3512/edit', id: '3512' });
	});

	it('draw a catalog view as the whole screen at the address WooCommerce registers for it', async () => {
		const routes = routesOfProducts('categories');

		expect(routes[0].path).toBe('/');
		expect(routes[0].component).not.toBe(productRoutes[0].component);
		// Nothing else lives at that address: a product route asked there falls back to the view.
		expect((await land(routes, '/product/3505')).path).toBe('/');
		// A view the app does not know is the products list, as at the products address.
		expect(routesOfProducts('unknown')[0].component).toBe(productRoutes[0].component);
	});

	it('send the old route of a view to the address the view lives at, with its filters', async () => {
		const leave = vi.fn();
		const routes = routesOfProducts('', { product_reviews: '/wp-admin/edit.php?post_type=product&page=product-reviews' }, leave);

		await land(routes, '/reviews?status=hold');
		expect(leave).toHaveBeenCalledWith('/wp-admin/edit.php?post_type=product&page=product-reviews#/?status=hold');
		expect(movedAddress('/wp-admin/edit.php?post_type=shop_coupon', '/coupons')).toBe('/wp-admin/edit.php?post_type=shop_coupon');
		// Without the address (a payload from before it existed) the list is shown instead.
		expect((await land(routes, '/coupons')).path).toBe('/');
		expect(leave).toHaveBeenCalledTimes(1);
	});

	it('send an id that is not a number back to the list', async () => {
		expect((await land(orderRoutes, '/order/abc')).path).toBe('/');
		expect((await land(productRoutes, '/product/abc')).path).toBe('/');
		expect((await land(subscriptionRoutes, '/subscription/abc')).path).toBe('/');
	});
});
