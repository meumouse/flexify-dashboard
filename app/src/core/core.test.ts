import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useConfirm, useConfirmStore } from '@/composables/useConfirm';
import { useSessionStore } from '@/stores/session';
import { resetApiClients, useApi, useNamespace } from './api';
import { ApiError } from './api/client';
import { bootData, bootJson, resetBoot, setScreenBoot } from './boot';
import { errorMessage } from './errors';
import { htmlToText } from './html';

/** Print the page the PHP would: the main script tag and a JSON block. */
function printPage(): void {
	document.body.innerHTML = `
		<script id="fd-script"
			rest-base="https://shop.test/wp-json/"
			rest-nonce="abc123"
			admin-url="https://shop.test/wp-admin/"
			user-id="7"
			user-name="ana"
			can-manage-options="1"
			current-user='{"ID":7,"display_name":"Ana Souza","avatar":"https://shop.test/a.png"}'
			user-allcaps='{"edit_posts":true,"manage_woocommerce":false}'
		></script>
		<script type="application/json" id="fd-admin-menu">[{"slug":"index.php"}]</script>
		<script type="application/json" id="fd-broken">{not json</script>
	`;
}

beforeEach(() => {
	resetBoot();
	resetApiClients();
	printPage();
	setActivePinia(createPinia());
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('boot data', () => {
	it('reads the main script tag once', () => {
		expect(bootData().restBase).toBe('https://shop.test/wp-json/');

		document.getElementById('fd-script')!.setAttribute('rest-base', 'https://changed.test/');

		expect(bootData().restBase).toBe('https://shop.test/wp-json/');
	});

	it('parses JSON blocks, and falls back on a missing or broken one', () => {
		expect(bootJson('fd-admin-menu', [])).toEqual([{ slug: 'index.php' }]);
		expect(bootJson('fd-missing', 'fallback')).toBe('fallback');
		expect(bootJson('fd-broken', null)).toBeNull();
	});

	it('gives every caller the payload of the tag the screen named, whoever read first', () => {
		document.body.insertAdjacentHTML('beforeend', `<script id="fd-woocommerce-script" woocommerce-data='{"hpos":true}'></script>`);

		// The shell reads before the screen: no tag yet, and the capability map is consumed.
		expect(bootData().page.woocommerce).toBeUndefined();

		expect(bootData('#fd-woocommerce-script').page.woocommerce).toEqual({ hpos: true });
		expect(bootData().page.woocommerce).toEqual({ hpos: true });
		expect(bootData().currentUser?.allcaps?.edit_posts).toBe(true);
	});

	it('starts a hosted screen from what the shell fetched, not from the first screen left in the document', () => {
		document.body.insertAdjacentHTML('beforeend', `<script id="fd-posts-script" supports_tags="1"></script><script type="application/json" id="fd-users-page-data">{"me":7}</script>`);

		expect(bootData('#fd-posts-script').page.supportsTags).toBe(true);
		expect(bootJson('fd-users-page-data', null)).toEqual({ me: 7 });

		setScreenBoot({ attrs: { 'woocommerce-data': '{"hpos":false}' }, json: { 'fd-users-page-data': { me: 9 }, 'fd-empty': null } });

		expect(bootData('#fd-woocommerce-script').page).toEqual({ woocommerce: { hpos: false } });
		expect(bootJson('fd-users-page-data', null)).toEqual({ me: 9 });
		expect(bootJson('fd-empty', 'fallback')).toBe('fallback');
		// The site and the user belong to the document: they are not read again.
		expect(bootData().restBase).toBe('https://shop.test/wp-json/');
		expect(bootData().currentUser?.allcaps?.edit_posts).toBe(true);

		setScreenBoot(null);

		expect(bootJson('fd-users-page-data', null)).toEqual({ me: 7 });
	});
});

describe('session store', () => {
	it('exposes the user and answers capabilities from the boot data', () => {
		const session = useSessionStore();

		expect(session.user.name).toBe('Ana Souza');
		expect(session.user.avatar).toBe('https://shop.test/a.png');
		expect(session.can('edit_posts')).toBe(true);
		expect(session.can('manage_woocommerce')).toBe(false);
		expect(session.can('unknown_capability')).toBe(false);
	});
});

describe('API clients', () => {
	it('send the nonce to the namespace under the REST root', async () => {
		const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('[]', { status: 200, headers: { 'X-WP-Total': '0', 'X-WP-TotalPages': '0' } }));

		await useApi().wp.request('GET', 'posts');

		const [url, init] = fetch.mock.calls[0]!;

		expect(url).toBe('https://shop.test/wp-json/wp/v2/posts');
		expect((init?.headers as Record<string, string>)['X-WP-Nonce']).toBe('abc123');
	});

	it('are shared per namespace', () => {
		expect(useNamespace('wc/v3')).toBe(useNamespace('wc/v3'));
		expect(useNamespace('wc/v3')).not.toBe(useNamespace('wp/v2'));
	});
});

describe('confirmations', () => {
	it('resolve with the answer, and a second question answers the first with no', async () => {
		const confirm = useConfirm();
		const store = useConfirmStore();

		const first = confirm({ title: 'Delete?' });
		const second = confirm({ title: 'Really?' });

		expect(store.pending?.title).toBe('Really?');

		store.answer(true);

		await expect(first).resolves.toBe(false);
		await expect(second).resolves.toBe(true);
		expect(store.pending).toBeNull();
	});
});

describe('errors and HTML', () => {
	it('show the message of an API error and a generic sentence for anything else', () => {
		expect(errorMessage(new ApiError('Sorry, you are not allowed to do that.', 'rest_forbidden', 403))).toBe('Sorry, you are not allowed to do that.');
		expect(errorMessage(new TypeError('x is undefined'))).toBe('Something went wrong. Try again.');
	});

	it('turn rendered HTML into text without running it', () => {
		expect(htmlToText('Rock &#8216;n&#8217; Roll <em>sale</em>')).toBe('Rock ‘n’ Roll sale');
		expect(htmlToText('<img src=x onerror="window.hacked = true">')).toBe('');
		expect((window as unknown as { hacked?: boolean }).hacked).toBeUndefined();
	});
});
