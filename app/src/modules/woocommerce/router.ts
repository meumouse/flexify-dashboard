import { createRouter, createWebHashHistory, type RouteRecordRaw, type Router } from 'vue-router';

/**
 * The router of a WooCommerce screen, on the address hash (`#/order/12`): the PHP page stays the
 * same and the screen moves inside it.
 *
 * Going back to a list puts it where it was scrolled; a new page starts at the top. That, with the
 * filters kept in the address, is what makes list → detail → back feel like a stack on a phone.
 *
 * @param routes The screen's routes.
 */
export function createWooRouter(routes: RouteRecordRaw[]): Router {
	return createRouter({
		history: createWebHashHistory(),
		routes,
		scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
	});
}
