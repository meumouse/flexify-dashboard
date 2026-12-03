import { createMemoryHistory, createRouter, type RouteRecordRaw } from 'vue-router';
import { describe, expect, it } from 'vitest';
import { routes as orderRoutes } from './orders/routes';
import { routes as productRoutes } from './products/routes';
import { routes as subscriptionRoutes } from './subscriptions/routes';

/** Where a path ends up once the router has matched it (and followed any redirect). */
async function land(routes: RouteRecordRaw[], path: string): Promise<{ path: string; id: unknown }> {
	const router = createRouter({ history: createMemoryHistory(), routes });

	await router.push(path);

	return { path: router.currentRoute.value.path, id: router.currentRoute.value.params.id };
}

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

	it('send an id that is not a number back to the list', async () => {
		expect((await land(orderRoutes, '/order/abc')).path).toBe('/');
		expect((await land(productRoutes, '/product/abc')).path).toBe('/');
		expect((await land(subscriptionRoutes, '/subscription/abc')).path).toBe('/');
	});
});
