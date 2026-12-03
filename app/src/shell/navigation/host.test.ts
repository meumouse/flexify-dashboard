import { flushPromises } from '@vue/test-utils';
import { createPinia, defineStore, type Pinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h, ref } from 'vue';
import { bootJson, resetBoot } from '@/core/boot';
import { onLeaveScreen, resetLeaveGuards } from '@/core/leave';
import { mountScreen, unmountActiveScreen, type ScreenOptions } from '@/core/mount';
import { installScreenHost, navigate, onScreenShown, useScreenHost } from './host';

const ADMIN = 'https://site.test/wp-admin/';

const useDraft = defineStore('users-draft', () => ({ text: ref('') }));
const useSession = defineStore('session', () => ({ user: ref('ana') }));

// Two fake screens: each mounts a paragraph on its mount point, as a real one mounts its app.
vi.mock('./loaders', () => ({
	screenOfEntry: (entry: string) => entry.replace(/^entries\//, '').replace(/\.ts$/, ''),
	SCREEN_LOADERS: {
		users: async () => ({
			mount: (options: ScreenOptions = {}) =>
				mountScreen(
					'fd-users-page',
					{
						setup() {
							useDraft().text = 'typed';
							useSession();

							return () => h('p', `users ${String(bootJson<{ me?: number }>('fd-users-page-data', {}).me)}`);
						},
					},
					options,
				),
		}),
		media: async () => ({ mount: (options: ScreenOptions = {}) => mountScreen('fd-media-page', { render: () => h('p', 'media') }, options) }),
	},
}));

const screen = (name: string, mount: string, extra: Record<string, unknown> = {}) => ({
	entry: `entries/${name}.ts`,
	mount,
	attrs: {},
	json: { 'fd-admin-menu': [], ...extra },
	title: `${name} ‹ Site`,
	body_class: '',
	rest_nonce: 'abc',
});

let answers: Record<string, unknown>;
let loaded: string[];
let busyDuringFetch: boolean[];
let pinia: Pinia;
let stop: () => void;

/** Answer the screen requests from `answers`; anything else gets a page, as the server would. */
function stubFetch(): void {
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: URL | string) => {
			busyDuringFetch.push(useScreenHost().navigating.value);

			const url = new URL(String(input));
			const body = answers[`${url.pathname.split('/').pop()}${url.search}`];

			return body === undefined
				? new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } })
				: new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
		}),
	);
}

/** The page as a hosted screen loaded it: the content element, a screen mounted in it, a few links. */
function printPage(): void {
	document.body.innerHTML = `
		<nav>
			<a id="to-users" href="${ADMIN}users.php">Users</a>
			<a id="to-media" href="${ADMIN}upload.php">Media</a>
			<a id="to-new" href="${ADMIN}user-new.php">Add user</a>
			<a id="to-native" href="${ADMIN}post-new.php">New post</a>
			<a id="to-tab" href="${ADMIN}users.php" target="_blank">Users in a tab</a>
		</nav>
		<div id="wpcontent"><div id="fd-comments-page"></div><script type="application/json" id="fd-users-page-data">{"me":1}</script></div>
	`;
	window.history.replaceState(null, '', '/wp-admin/edit-comments.php');
	mountScreen('fd-comments-page', { render: () => h('p', 'comments') });
}

/**
 * Click a link and say whether the host took it. A listener added after the host's sees what the
 * host decided, and then stops the click itself: the test page must not really go anywhere.
 */
function click(id: string, init: MouseEventInit = {}): boolean {
	let taken = false;

	const after = (event: Event) => {
		taken = event.defaultPrevented;
		event.preventDefault();
	};

	document.addEventListener('click', after);
	document.getElementById(id)!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init }));
	document.removeEventListener('click', after);

	return taken;
}
const content = () => document.querySelector('#wpcontent p')?.textContent;

/** Let a navigation run its course: the code, the answer, a redirect and the mount are separate turns. */
async function arrive(): Promise<void> {
	for (let turn = 0; turn < 5; turn++) {
		await flushPromises();
	}
}

beforeEach(() => {
	resetBoot();
	resetLeaveGuards();
	answers = {
		'users.php': screen('users', 'fd-users-page', { 'fd-users-page-data': { me: 7 } }),
		'upload.php': screen('media', 'fd-media-page'),
		'user-new.php': { redirect: `${ADMIN}users.php#/new` },
	};
	loaded = [];
	busyDuringFetch = [];
	stubFetch();
	// happy-dom starts on about:blank; the host compares against the site's address.
	(window as unknown as { happyDOM?: { setURL: (url: string) => void } }).happyDOM?.setURL(`${ADMIN}edit-comments.php`);
	printPage();
	pinia = createPinia();
	stop = installScreenHost({ pinia, adminUrl: ADMIN, loadPage: (address) => loaded.push(address) });
});

afterEach(() => {
	stop();
	unmountActiveScreen();
	vi.unstubAllGlobals();
	document.body.innerHTML = '';
});

describe('the shell as host', () => {
	it('swaps the screen in place on a link to a hosted screen, and says so', async () => {
		const shown: string[] = [];

		onScreenShown((context) => shown.push(context.entry));
		expect(click('to-users')).toBe(true);
		await arrive();

		// The bar was up while the answer was on its way, and comes down once the screen is drawn and
		// has nothing left to wait for.
		expect(busyDuringFetch).toEqual([true]);
		await vi.waitFor(() => expect(useScreenHost().navigating.value).toBe(false));

		expect(loaded).toEqual([]);
		// The screen starts from what the server sent, not from the block the first page left behind.
		expect(content()).toBe('users 7');
		expect(document.getElementById('fd-comments-page')).toBeNull();
		expect(window.location.pathname).toBe('/wp-admin/users.php');
		expect(document.title).toBe('users ‹ Site');
		expect(useScreenHost().announcement.value).toBe('users ‹ Site');
		expect(useScreenHost().location.value).toBe(`${ADMIN}users.php`);
		expect(shown).toEqual(['entries/users.ts']);
		expect(document.activeElement?.id).toBe('wpcontent');
	});

	it('asks the address without its fragment and with the header that names the request', async () => {
		await navigate(`${ADMIN}users.php#/user/3`);

		const [url, init] = vi.mocked(fetch).mock.calls[0] as [URL, RequestInit];

		expect(String(url)).toBe(`${ADMIN}users.php`);
		expect((init.headers as Record<string, string>)['X-Flexify-Screen']).toBe('1');
		expect(window.location.hash).toBe('#/user/3');
	});

	it('leaves to the browser what is not a plain click on a link to a hosted screen', async () => {
		expect(click('to-users', { ctrlKey: true })).toBe(false);
		expect(click('to-tab')).toBe(false);
		expect(click('to-native')).toBe(false);
		await flushPromises();

		expect(fetch).not.toHaveBeenCalled();
		expect(content()).toBe('comments');
	});

	it('loads the page when the server does not answer with the screen', async () => {
		delete answers['upload.php'];
		click('to-media');
		await flushPromises();

		expect(loaded).toEqual([`${ADMIN}upload.php`]);
		expect(content()).toBe('comments');
	});

	it('shows the screen the server names when the address suggested another', async () => {
		// Several screens share a file (edit.php is posts and products); only the server knows which.
		answers['upload.php'] = screen('users', 'fd-users-page', { 'fd-users-page-data': { me: 4 } });
		await navigate(`${ADMIN}upload.php`);

		expect(loaded).toEqual([]);
		expect(content()).toBe('users 4');
	});

	it('loads the page when the server names a screen the shell does not host', async () => {
		answers['upload.php'] = screen('unknown', 'fd-unknown-page');
		await navigate(`${ADMIN}upload.php`);

		expect(loaded).toEqual([`${ADMIN}upload.php`]);
		expect(content()).toBe('comments');
	});

	it('follows a redirect answered as an address, fragment included', async () => {
		click('to-new');
		await arrive();

		expect(loaded).toEqual([]);
		expect(content()).toBe('users 7');
		expect(`${window.location.pathname}${window.location.hash}`).toBe('/wp-admin/users.php#/new');
	});

	it('stays when the screen on the page refuses to go', async () => {
		onLeaveScreen(() => false);
		click('to-users');
		await flushPromises();

		expect(fetch).not.toHaveBeenCalled();
		expect(content()).toBe('comments');
		expect(window.location.pathname).toBe('/wp-admin/edit-comments.php');
	});

	it('gives each visit fresh stores, and keeps the ones that belong to the document', async () => {
		await navigate(`${ADMIN}users.php`);
		expect(useDraft(pinia).text).toBe('typed');

		const session = useSession(pinia);

		await navigate(`${ADMIN}upload.php`);

		expect(content()).toBe('media');
		expect(pinia.state.value['users-draft']).toBeUndefined();
		expect(useSession(pinia)).toBe(session);
	});

	it('goes back to the previous screen when the browser does', async () => {
		await navigate(`${ADMIN}users.php`);
		await navigate(`${ADMIN}upload.php`);

		window.history.replaceState(null, '', '/wp-admin/users.php');
		window.dispatchEvent(new PopStateEvent('popstate'));
		await flushPromises();

		expect(content()).toBe('users 7');
		expect(loaded).toEqual([]);
	});

	it('gives the body the classes of the screen on show, in place of the previous screen’s', async () => {
		answers['users.php'] = { ...screen('users', 'fd-users-page'), body_class: 'flexify-dashboard-custom-page users-extra' };
		answers['upload.php'] = { ...screen('media', 'fd-media-page'), body_class: 'flexify-dashboard-custom-page fd-woocommerce-page' };
		document.body.classList.add('wp-admin');

		await navigate(`${ADMIN}users.php`);
		expect([...document.body.classList]).toEqual(['wp-admin', 'flexify-dashboard-custom-page', 'users-extra']);

		await navigate(`${ADMIN}upload.php`);
		expect([...document.body.classList]).toEqual(['wp-admin', 'flexify-dashboard-custom-page', 'fd-woocommerce-page']);

		document.body.className = '';
	});

	it('asks for the screen as the link is pressed, and the click uses that answer', async () => {
		document.getElementById('to-users')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }));
		expect(fetch).toHaveBeenCalledTimes(1);

		click('to-users');
		await arrive();

		expect(content()).toBe('users 7');
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it('does not ask on a press of the wrong button, or of a link it would not follow', () => {
		document.getElementById('to-users')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 2 }));
		document.getElementById('to-native')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }));
		document.getElementById('to-tab')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }));

		expect(fetch).not.toHaveBeenCalled();
	});

	it('keeps the bar up while the browser loads a page the shell does not host', () => {
		expect(click('to-native')).toBe(false);
		expect(useScreenHost().navigating.value).toBe(true);

		// Coming back to this document from the browser's cache finds the bar down.
		window.dispatchEvent(new Event('pageshow'));
		expect(useScreenHost().navigating.value).toBe(false);
	});

	it('leaves the bar alone for a link that opens elsewhere', () => {
		click('to-tab');
		click('to-users', { ctrlKey: true });

		expect(useScreenHost().navigating.value).toBe(false);
	});

	it('switched off, loads every page and still shows the wait', async () => {
		stop();
		stop = installScreenHost({ pinia, adminUrl: ADMIN, inPlace: false, loadPage: (address) => loaded.push(address) });

		expect(click('to-users')).toBe(false);
		expect(useScreenHost().navigating.value).toBe(true);
		expect(fetch).not.toHaveBeenCalled();
		expect(content()).toBe('comments');
	});

	it('does not touch a page it did not mount a screen on', async () => {
		unmountActiveScreen();
		expect(click('to-users')).toBe(false);
		await navigate(`${ADMIN}users.php`);

		expect(fetch).not.toHaveBeenCalled();
		expect(loaded).toEqual([`${ADMIN}users.php`]);
	});
});
