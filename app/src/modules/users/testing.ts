import { PiniaColada } from '@pinia/colada';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { vi } from 'vitest';
import type { Component } from 'vue';
import { createMemoryHistory, createRouter, type RouteRecordRaw } from 'vue-router';
import { resetApiClients } from '@/core/api';
import { resetBoot } from '@/core/boot';

/**
 * What the component tests of the admin screens share: the page the PHP would print, a fetch that
 * answers from a table, and a screen mounted the way `mountScreen()` (core/mount) mounts it, on a
 * router.
 *
 * Only imported by `*.test.ts` files.
 */

/** A request the stubbed fetch received. */
export interface SentRequest {
	url: string;
	method: string;
	body: unknown;
}

/**
 * Print `#fd-script` as the PHP does, for the session store and the REST clients.
 *
 * @param extra More attributes, e.g. `active-plugins='[...]'`.
 */
export function printBootPage(extra = ''): void {
	resetBoot();
	resetApiClients();
	document.body.innerHTML = `<script id="fd-script" rest-base="https://site.test/wp-json/" rest-nonce="nonce-1" admin-url="https://site.test/wp-admin/" login-url="https://site.test/wp-login.php" user-id="1" user-name="Maria" can-manage-options="1" ${extra}></script>`;
}

/**
 * Answer every request from `respond`, and keep what was sent.
 *
 * @param respond Body for a request (an object is sent as JSON); `total` sets X-WP-Total.
 */
export function stubFetch(respond: (request: SentRequest) => unknown, total = 2): SentRequest[] {
	const sent: SentRequest[] = [];

	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			const request: SentRequest = {
				url: String(input),
				method: init?.method ?? 'GET',
				body: typeof init?.body === 'string' ? JSON.parse(init.body) : (init?.body ?? null),
			};

			sent.push(request);

			return new Response(JSON.stringify(respond(request) ?? null), {
				status: 200,
				headers: { 'Content-Type': 'application/json', 'X-WP-Total': String(total), 'X-WP-TotalPages': '1' },
			});
		}),
	);

	return sent;
}

/**
 * Mount a screen with Pinia, Pinia Colada and a router on memory history, attached to the document
 * (the dialogs are native and need it).
 *
 * @param root The screen's root component (it renders `<RouterView>`).
 * @param routes The screen's routes.
 * @param path Where the router starts.
 */
export async function mountForTest(root: Component, routes: RouteRecordRaw[], path = '/') {
	const pinia = createPinia();

	setActivePinia(pinia);

	const router = createRouter({ history: createMemoryHistory(), routes });

	await router.push(path);

	const wrapper = mount(root, { global: { plugins: [pinia, PiniaColada, router] }, attachTo: document.body });

	await settle();

	return { wrapper, router };
}

/** Let the requests answer and the screen redraw. */
export async function settle(): Promise<void> {
	for (let index = 0; index < 4; index += 1) {
		await flushPromises();
		await new Promise((resolve) => setTimeout(resolve, 0));
	}
}

/**
 * The button whose text (or accessible name) is `name`, inside `root`.
 *
 * @param name Visible text or aria-label.
 * @param root Where to look; the whole document by default.
 */
export function button(name: string, root: ParentNode = document): HTMLButtonElement {
	const found = [...root.querySelectorAll<HTMLButtonElement>('button, [role="menuitem"], [role="switch"], [role="tab"]')].find(
		(element) => element.textContent?.trim() === name || element.getAttribute('aria-label') === name,
	);

	if (!found) {
		throw new Error(`No button named "${name}"`);
	}

	return found;
}

/**
 * Type into an input the way the user does, so `v-model` sees it.
 *
 * @param input The field.
 * @param value The text.
 */
export function typeInto(input: HTMLInputElement | HTMLTextAreaElement, value: string): void {
	input.value = value;
	input.dispatchEvent(new Event('input'));
}
