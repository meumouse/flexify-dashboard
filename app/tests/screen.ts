import { PiniaColada } from '@pinia/colada';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { createMemoryHistory, createRouter, type RouteRecordRaw, type Router } from 'vue-router';
import { resetApiClients } from '@/core/api';
import { resetBoot } from '@/core/boot';

/**
 * What a screen test needs around the screen: the boot data the PHP side prints, a router in
 * memory, Pinia with Pinia Colada, and a clean page afterwards.
 */

const mounted: VueWrapper[] = [];

/**
 * Print the boot data a screen reads (`#fd-script`), as WordPress would, after forgetting the
 * previous test's boot and API clients.
 *
 * @param extra More markup after the boot script: a screen's own data script, attributes the
 *   default one does not have.
 * @param attributes Attributes that replace the default ones of `#fd-script`.
 */
export function printBoot(extra = '', attributes = 'rest-base="https://site.test/wp-json/" rest-nonce="n" admin-url="https://site.test/wp-admin/" user-id="1"'): void {
	resetBoot();
	resetApiClients();
	document.body.innerHTML = `<script id="fd-script" ${attributes}></script>${extra}`;
}

/**
 * Mount a component on the given routes, already on `path`, and wait for its first requests.
 *
 * @param component The screen, or a piece of it.
 * @param routes The screen's routes.
 * @param options Where the router starts, and the component's props.
 */
export async function mountScreen(component: object, routes: RouteRecordRaw[], options: { path?: string; props?: Record<string, unknown> } = {}): Promise<{ wrapper: VueWrapper; router: Router }> {
	const router = createRouter({ history: createMemoryHistory(), routes });

	await router.push(options.path ?? '/');

	const wrapper = mount(component, { props: options.props, attachTo: document.body, global: { plugins: [createPinia(), PiniaColada, router] } });

	mounted.push(wrapper);
	await flushPromises();

	return { wrapper, router };
}

/** Unmount whatever {@link mountScreen} mounted and empty the page. For `afterEach`. */
export function cleanScreen(): void {
	mounted.splice(0).forEach((wrapper) => wrapper.unmount());
	document.body.innerHTML = '';
}
