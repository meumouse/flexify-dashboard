import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { liveBootJson } from '@/core/boot';
import { SCREEN_HEADER } from '@/core/screenContext';
import { printBootPage, settle } from '@/modules/users/testing';
import { BAR_SCRIPT_ID, type Bar } from '@/shared/menu/bar';
import { MENU_SCRIPT_ID } from '@/shared/menu/read';
import { reloadShellData } from './reloadShellData';
import { resetAdminMenu, useAdminMenu } from './useAdminMenu';

const item = (id: string, name: string) => ({ id, name, url: `admin.php?page=${id}` });
const bar = (label: string): Bar => ({ primary: [{ id: 'wp-admin-bar-sample', label, count: null, html: '', href: '', target: '', tooltip: '', classes: [], children: [] }], secondary: [] });

const screen = (menu: unknown[], toolbar: Bar) => ({
	entry: 'entries/plugins.ts',
	mount: 'fd-plugins-page',
	attrs: {},
	json: { [MENU_SCRIPT_ID]: menu, [BAR_SCRIPT_ID]: toolbar },
	title: 'Plugins',
	body_class: '',
	rest_nonce: 'nonce-2',
});

/** Answer the address of the page with `answers`, in turn; the REST requests of the menu get an empty list. */
function stubScreen(...answers: unknown[]): () => number {
	let asked = 0;

	vi.stubGlobal(
		'fetch',
		vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
			const forScreen = SCREEN_HEADER in ((init?.headers as Record<string, string> | undefined) ?? {});
			const body = forScreen ? answers[asked++] : [];

			return body === undefined
				? new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } })
				: new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
		}),
	);

	return () => asked;
}

const names = () => useAdminMenu().menu.value.map((entry) => entry.name);
const toolbar = () => liveBootJson<Bar | null>(BAR_SCRIPT_ID, null).value?.primary.map((entry) => entry.label);

beforeEach(() => {
	printBootPage();
	document.body.insertAdjacentHTML(
		'beforeend',
		`<script type="application/json" id="${MENU_SCRIPT_ID}">${JSON.stringify([item('posts', 'Posts')])}</script><script type="application/json" id="${BAR_SCRIPT_ID}">${JSON.stringify(bar('Before'))}</script>`,
	);
	window.localStorage.clear();
	window.history.replaceState(null, '', '/wp-admin/admin.php?page=plugin-manager');
	setActivePinia(createPinia());
	resetAdminMenu();
});

afterEach(() => {
	vi.unstubAllGlobals();
	document.body.innerHTML = '';
});

describe('reloadShellData', () => {
	it('draws the menu and the toolbar the address answers now', async () => {
		stubScreen(screen([item('posts', 'Posts'), item('sample', 'Sample')], bar('After')));
		expect(names()).toEqual(['Posts']);
		expect(toolbar()).toEqual(['Before']);

		await reloadShellData();
		await settle();

		expect(names()).toEqual(['Posts', 'Sample']);
		expect(toolbar()).toEqual(['After']);
	});

	it('asks again when a plugin just switched on answers with its welcome redirect', async () => {
		const asked = stubScreen({ redirect: 'https://site.test/wp-admin/admin.php?page=welcome' }, screen([item('sample', 'Sample')], bar('After')));

		names();
		await reloadShellData();
		await settle();

		expect(asked()).toBe(2);
		expect(names()).toEqual(['Sample']);
	});

	it('leaves both as they are when the address does not answer a screen', async () => {
		stubScreen(undefined);
		names();
		await settle();

		await reloadShellData();
		await settle();

		expect(names()).toEqual(['Posts']);
		expect(toolbar()).toEqual(['Before']);
	});

	it('drops an answer that arrives after the user went to another screen', async () => {
		stubScreen(screen([item('sample', 'Sample')], bar('After')));
		names();
		await settle();

		const reloading = reloadShellData();

		window.history.replaceState(null, '', '/wp-admin/users.php');
		await reloading;
		await settle();

		expect(names()).toEqual(['Posts']);
		expect(toolbar()).toEqual(['Before']);
	});
});
