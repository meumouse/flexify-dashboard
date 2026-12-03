import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchScreen, parseScreenAnswer } from './screenContext';

afterEach(() => vi.unstubAllGlobals());

describe('parseScreenAnswer', () => {
	it('reads a screen, filling what is missing', () => {
		expect(parseScreenAnswer({ entry: 'entries/users.ts', mount: 'fd-users-page', attrs: { count: 3 }, json: { a: 1 } })).toEqual({
			kind: 'screen',
			context: { entry: 'entries/users.ts', mount: 'fd-users-page', attrs: { count: '3' }, json: { a: 1 }, title: '', body_class: '', rest_nonce: '' },
		});
	});

	it('reads a redirect', () => {
		expect(parseScreenAnswer({ redirect: 'https://site.test/wp-admin/users.php#/new' })).toEqual({ kind: 'redirect', to: 'https://site.test/wp-admin/users.php#/new' });
	});

	it('takes anything else for a page', () => {
		for (const body of [null, 'text', [], {}, { entry: 'entries/users.ts' }, { mount: 'x' }, { entry: 3, mount: 'x' }, { redirect: '' }]) {
			expect(parseScreenAnswer(body)).toEqual({ kind: 'page' });
		}
	});
});

describe('fetchScreen', () => {
	const answer = (body: string, type: string, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status, headers: { 'content-type': type } })));

	it('answers a page for HTML, an error status, a broken body or no network', async () => {
		answer('<html>', 'text/html; charset=UTF-8');
		expect(await fetchScreen('https://site.test/wp-admin/users.php')).toEqual({ kind: 'page' });

		answer('{"entry":"entries/users.ts","mount":"m"}', 'application/json', 403);
		expect(await fetchScreen('https://site.test/wp-admin/users.php')).toEqual({ kind: 'page' });

		answer('Notice: something{"entry"', 'application/json');
		expect(await fetchScreen('https://site.test/wp-admin/users.php')).toEqual({ kind: 'page' });

		vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))));
		expect(await fetchScreen('https://site.test/wp-admin/users.php')).toEqual({ kind: 'page' });
	});

	it('answers the screen for JSON', async () => {
		answer('{"entry":"entries/users.ts","mount":"fd-users-page"}', 'application/json; charset=UTF-8');

		expect((await fetchScreen('https://site.test/wp-admin/users.php')).kind).toBe('screen');
	});
});
