import { afterEach, describe, expect, it, vi } from 'vitest';
import { button } from '@/modules/users/testing';
import { cleanScreen, mountScreen, printBoot } from '@/../tests/screen';
import type { ApiMenuItem } from '@/shared/wp/navMenu';
import NavMenusApp from './NavMenusApp.vue';

const item = (id: number, title: string, parent: number, order: number): ApiMenuItem => ({ id, title: { raw: title, rendered: title }, url: `/${title.toLowerCase()}`, type: 'custom', object: 'custom', object_id: 0, target: '', classes: [''], attr_title: '', parent, menu_order: order });

const menus = [{ id: 3, name: 'Main', locations: [], auto_add: false }];
const items = [item(10, 'Home', 0, 1), item(11, 'About', 0, 2), item(12, 'Team', 11, 3)];
const blank = [{ path: '/', component: { template: '<i />' } }];

type Sent = { url: string; method: string; body: Record<string, unknown> | null };

/** Answer the routes of the screen, recording every write. */
function serve(): Sent[] {
	const sent: Sent[] = [];
	let created = 100;

	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			const url = String(input);
			const method = init?.method ?? 'GET';
			const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null;

			if (method !== 'GET') {
				sent.push({ url: url.split('wp/v2/')[1] ?? url, method, body });
			}

			const answer =
				method !== 'GET'
					? { id: Number(/menu-items\/(\d+)/.exec(url)?.[1] ?? created++) }
					: url.includes('menu-locations')
						? { primary: { name: 'primary', description: 'Primary menu', menu: 0 } }
						: url.includes('menu-items')
							? items
							: url.includes('/search')
								? []
								: menus;

			return new Response(JSON.stringify(answer), { status: 200, headers: { 'Content-Type': 'application/json', 'X-WP-Total': '3', 'X-WP-TotalPages': '1' } });
		}),
	);

	return sent;
}

const titles = () => [...document.querySelectorAll('[data-row]')].map((row) => `${'-'.repeat(Number(row.getAttribute('data-depth')))}${row.getAttribute('data-row')}`);

afterEach(() => {
	vi.unstubAllGlobals();
	cleanScreen();
});

describe('navigation menus screen', () => {
	it('draws the menu as rows, children set in under their parent', async () => {
		serve();
		printBoot();
		await mountScreen(NavMenusApp, blank);
		await vi.waitFor(() => expect(titles()).toEqual(['Home', 'About', '-Team']));

		expect(button('Save menu').disabled).toBe(true);
		expect(document.querySelector('[data-testid="menu-settings"]')?.textContent).toContain('Primary menu');
	});

	it('saves the rows top to bottom, a child naming the parent that was just stored', async () => {
		const sent = serve();

		printBoot();
		await mountScreen(NavMenusApp, blank);
		await vi.waitFor(() => expect(titles()).toHaveLength(3));

		// About, with Team under it, goes above Home.
		button('Move “About” up').click();
		await vi.waitFor(() => expect(titles()).toEqual(['About', '-Team', 'Home']));
		await vi.waitFor(() => expect(button('Save menu').disabled).toBe(false));

		button('Save menu').click();
		await vi.waitFor(() => expect(sent.filter((request) => request.url.startsWith('menu-items'))).toHaveLength(3));

		expect(sent[0]).toMatchObject({ url: 'menus/3', body: { name: 'Main' } });
		expect(sent.slice(1).map((request) => `${request.url}:${request.body?.menu_order}:${request.body?.parent}`)).toEqual(['menu-items/11:1:0', 'menu-items/12:2:11', 'menu-items/10:3:0']);
	});

	it('deletes on save what was removed from the menu', async () => {
		const sent = serve();

		printBoot();
		await mountScreen(NavMenusApp, blank);
		await vi.waitFor(() => expect(titles()).toHaveLength(3));

		button('Edit “Home”').click();
		await vi.waitFor(() => expect(button('Remove from the menu')).toBeTruthy());
		button('Remove from the menu').click();
		await vi.waitFor(() => expect(titles()).toEqual(['About', '-Team']));

		button('Save menu').click();
		await vi.waitFor(() => expect(sent.some((request) => request.method === 'DELETE')).toBe(true));

		expect(sent.find((request) => request.method === 'DELETE')!.url).toBe('menu-items/10?force=true');
	});
});
