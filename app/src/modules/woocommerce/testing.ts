import { PiniaColada } from '@pinia/colada';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { vi } from 'vitest';
import { h, type Component } from 'vue';
import { createMemoryHistory, createRouter, RouterView, type RouteRecordRaw } from 'vue-router';
import { resetApiClients } from '@/core/api';
import { resetBoot } from '@/core/boot';
import type { StoreData } from '@/shared/woo/types';

/**
 * What the WooCommerce component tests share: the page the PHP prints (with the store data on
 * `#fd-woocommerce-script`), a fetch that answers from a function, and a screen mounted the way the
 * entries mount it, on a router. Only imported by `*.test.ts` files.
 */

/** A request the stubbed fetch received. */
export interface SentRequest {
	url: URL;
	method: string;
	body: Record<string, unknown> | null;
}

/** The store data most tests start from. */
export const STORE: Partial<StoreData> = {
	active: true,
	currency: { code: 'BRL', symbol: 'R$', position: 'left_space', thousand_separator: '.', decimal_separator: ',', decimals: 2 },
	low_stock_amount: 5,
	product_editor: true,
	product_types: [
		{ value: 'simple', label: 'Simple product' },
		{ value: 'variable', label: 'Variable product' },
	],
	stock_statuses: [
		{ value: 'instock', label: 'In stock' },
		{ value: 'outofstock', label: 'Out of stock' },
	],
	order_statuses: [
		{ value: 'pending', label: 'Pagamento pendente', color: 'warning' },
		{ value: 'processing', label: 'Processando', color: 'primary' },
		{ value: 'on-hold', label: 'Aguardando', color: 'light' },
		{ value: 'completed', label: 'Concluído', color: 'success' },
	],
	payment_gateways: [{ value: 'pix', label: 'Pix' }],
	capabilities: { edit_products: true, delete_products: true, edit_shop_orders: true, delete_shop_orders: true },
	urls: { new_order: 'https://site.test/wp-admin/post-new.php', users: 'https://site.test/wp-admin/users.php' },
};

/**
 * Print `#fd-script` and `#fd-woocommerce-script` as the PHP does.
 *
 * @param store Store data printed on the WooCommerce tag.
 */
export function printWooPage(store: Partial<StoreData> = STORE): void {
	resetBoot();
	resetApiClients();

	const main = document.createElement('script');
	const woo = document.createElement('script');

	main.id = 'fd-script';
	Object.entries({ 'rest-base': 'https://site.test/wp-json/', 'rest-nonce': 'nonce-1', 'admin-url': 'https://site.test/wp-admin/', 'user-id': '1', 'can-manage-options': '1' }).forEach(
		([name, value]) => main.setAttribute(name, value),
	);
	woo.id = 'fd-woocommerce-script';
	woo.setAttribute('woocommerce-data', JSON.stringify(store));
	document.body.replaceChildren(main, woo);
}

/**
 * Answer every request from `respond`, and keep what was sent.
 *
 * @param respond Body of the answer; an array also sets `X-WP-Total` to its length.
 */
export function stubFetch(respond: (request: SentRequest) => unknown): SentRequest[] {
	const sent: SentRequest[] = [];

	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			const request: SentRequest = {
				url: new URL(String(input)),
				method: init?.method ?? 'GET',
				body: typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null,
			};

			sent.push(request);

			const body = respond(request) ?? null;

			// A responder may answer with a Response of its own, to try an error status.
			if (body instanceof Response) {
				return body;
			}

			return new Response(JSON.stringify(body), {
				status: 200,
				headers: { 'Content-Type': 'application/json', 'X-WP-Total': String(Array.isArray(body) ? body.length : 0), 'X-WP-TotalPages': '1' },
			});
		}),
	);

	return sent;
}

/** Let the requests answer and the screen redraw. */
export async function settle(): Promise<void> {
	for (let index = 0; index < 5; index += 1) {
		await flushPromises();
		await new Promise((resolve) => setTimeout(resolve, 0));
	}
}

/**
 * Mount a component with Pinia, Pinia Colada and a router on memory history, attached to the
 * document (the dialogs are native and need it).
 *
 * @param component What to mount.
 * @param options `routes` and the `path` to start at, `props` of the component.
 */
export async function mountWoo(component: Component, options: { routes?: RouteRecordRaw[]; path?: string; props?: Record<string, unknown> } = {}) {
	const pinia = createPinia();

	setActivePinia(pinia);

	const router = createRouter({ history: createMemoryHistory(), routes: options.routes ?? [{ path: '/:pathMatch(.*)*', component }] });

	await router.push(options.path ?? '/');

	const root = options.routes ? { render: () => h(RouterView) } : component;
	const wrapper = mount(root, { props: options.routes ? undefined : options.props, global: { plugins: [pinia, PiniaColada, router] }, attachTo: document.body });

	await settle();

	return { wrapper, router, pinia };
}

/**
 * The button (or tab, menu item, switch) whose text or accessible name is `name`.
 *
 * @param name Visible text or aria-label; a RegExp matches either.
 */
export function button(name: string | RegExp): HTMLButtonElement {
	const matches = (text: string | null | undefined) => (typeof name === 'string' ? text?.trim() === name : name.test(text?.trim() ?? ''));
	const found = [...document.querySelectorAll<HTMLButtonElement>('button, [role="tab"], [role="menuitem"], [role="switch"]')].find(
		(element) => matches(element.textContent) || matches(element.getAttribute('aria-label')),
	);

	if (!found) {
		throw new Error(`No button named "${String(name)}"`);
	}

	return found;
}

/** The input a `<label>` names. */
export function field(label: string): HTMLInputElement {
	const target = [...document.querySelectorAll('label')].find((element) => element.textContent?.replace('*', '').trim() === label);
	const input = target ? document.getElementById(target.htmlFor) : null;

	if (!input) {
		throw new Error(`No field labelled "${label}"`);
	}

	return input as HTMLInputElement;
}

/** Type into a field so `v-model` sees it. */
export function typeInto(input: HTMLInputElement | HTMLTextAreaElement, value: string): void {
	input.value = value;
	input.dispatchEvent(new Event('input', { bubbles: true }));
}
