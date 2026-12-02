import { afterEach, describe, expect, it, vi } from 'vitest';
import { button, stubFetch } from '@/modules/users/testing';
import { cleanScreen, mountScreen, printBoot } from '@/../tests/screen';
import UpdatesApp from './UpdatesApp.vue';
import type { UpdatesAnswer } from './updates';

const answer = (extra: Partial<UpdatesAnswer> = {}): UpdatesAnswer => ({
	core: { current: '7.1.5', latest: '', locale: '', auto_major: false, auto_fixed: false },
	plugins: [
		{ file: 'akismet/akismet.php', slug: 'akismet', name: 'Akismet', version: '1.0', new_version: '2.0', has_package: true },
		{ file: 'pro/pro.php', slug: 'pro', name: 'Pro add-on', version: '1.0', new_version: '2.0', has_package: false },
	],
	themes: [{ stylesheet: 'twentytwentyfour', name: 'Twenty Twenty-Four', version: '1.0', new_version: '1.1', has_package: true }],
	translations: 0,
	last_checked: '2026-12-02T10:00:00',
	direct: true,
	can: { core: true, plugins: true, themes: true, translations: true },
	...extra,
});

const blank = [{ path: '/', component: { template: '<i />' } }];
const task = (id: string) => document.querySelector(`[data-task="${id}"]`)!;

afterEach(() => {
	vi.unstubAllGlobals();
	cleanScreen();
});

describe('updates screen', () => {
	it('runs the picked updates one after the other and says how each went', async () => {
		const sent: { url: string; method: string; body: null }[] = [];

		// The theme update fails with a message; the plugin update works.
		vi.stubGlobal(
			'fetch',
			vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
				const url = String(input);

				sent.push({ url, method: init?.method ?? 'GET', body: null });

				if ((init?.method ?? 'GET') === 'GET') {
					return new Response(JSON.stringify(answer()), { status: 200, headers: { 'Content-Type': 'application/json' } });
				}

				return url.includes('themes/')
					? new Response(JSON.stringify({ code: 'x', message: 'The package could not be installed.', data: { status: 500 } }), { status: 500, headers: { 'Content-Type': 'application/json' } })
					: new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
			}),
		);

		printBoot();
		await mountScreen(UpdatesApp, blank);
		await vi.waitFor(() => expect(document.querySelectorAll('[data-task]')).toHaveLength(3));

		// What WordPress cannot download has no box and says why.
		expect(task('plugin:pro/pro.php').querySelector('[role="checkbox"], input')).toBeNull();
		expect(task('plugin:pro/pro.php').textContent).toContain('licence');

		button('Update 2 selected').click();

		await vi.waitFor(() => expect(task('theme:twentytwentyfour').textContent).toContain('The package could not be installed.'));

		const posts = sent.filter((request) => request.method === 'POST').map((request) => request.url.split('flexify-dashboard/v1/')[1]);

		expect(posts).toEqual(['plugin/update/akismet', 'themes/twentytwentyfour/update']);
		expect(task('plugin:akismet/akismet.php').textContent).toContain('Updated');
	});

	it('offers no update where WordPress would ask for FTP credentials', async () => {
		stubFetch(() => answer({ direct: false, core: { current: '7.1.5', latest: '7.2', locale: 'en_US', auto_major: false, auto_fixed: false } }));
		printBoot();
		await mountScreen(UpdatesApp, blank);
		await vi.waitFor(() => expect(document.querySelector('[data-testid="updates-ftp"]')).not.toBeNull());

		expect([...document.querySelectorAll('button')].some((element) => /^Update/.test(element.textContent?.trim() ?? ''))).toBe(false);
		expect(document.querySelector('[data-testid="updates-core"]')?.textContent).toContain('7.2 is available');
	});
});
