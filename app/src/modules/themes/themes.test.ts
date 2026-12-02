import { afterEach, describe, expect, it, vi } from 'vitest';
import { button, stubFetch } from '@/modules/users/testing';
import { cleanScreen, mountScreen, printBoot } from '@/../tests/screen';
import ThemesApp from './ThemesApp.vue';
import type { Theme, ThemesAnswer } from './api';
import { routes } from './routes';

const theme = (stylesheet: string, extra: Partial<Theme> = {}): Theme => ({
	stylesheet,
	name: stylesheet,
	version: '1.0',
	author: 'WordPress',
	description: 'A theme.',
	screenshot: '',
	tags: [],
	active: false,
	in_use: false,
	parent: '',
	block_theme: true,
	update: null,
	auto_update: false,
	error: '',
	customize_url: '',
	...extra,
});

const answer = (themes: Theme[]): ThemesAnswer => ({ themes, can: { install: true, delete: true, update: true } });

const installed = [theme('Alpha', { active: true, in_use: true, customize_url: 'https://site.test/wp-admin/site-editor.php' }), theme('Beta', { update: { version: '2.0', url: '' } }), theme('Gamma', { error: 'The stylesheet is missing.' })];

const card = (name: string) => document.querySelector<HTMLElement>(`[data-theme="${name}"]`)!;

afterEach(() => {
	vi.unstubAllGlobals();
	cleanScreen();
});

describe('themes screen', () => {
	it('lists the installed themes with what each one allows', async () => {
		stubFetch(() => answer(installed));
		printBoot();
		await mountScreen(ThemesApp, routes);
		await vi.waitFor(() => expect(document.querySelectorAll('[data-theme]')).toHaveLength(3));

		expect(document.querySelector('h1')?.textContent).toContain('Themes');
		// The active theme is edited, not activated; a theme with an update offers it; a broken one offers nothing.
		expect(card('Alpha').textContent).toContain('Active');
		expect(card('Alpha').querySelector('a[href$="site-editor.php"]')).not.toBeNull();
		expect([...card('Alpha').querySelectorAll('button')].some((element) => element.textContent?.trim() === 'Activate')).toBe(false);
		expect(card('Beta').textContent).toContain('Update to 2.0');
		expect(card('Gamma').textContent).toContain('The stylesheet is missing.');
		expect([...card('Gamma').querySelectorAll('button')].some((element) => element.textContent?.trim() === 'Activate')).toBe(false);
	});

	it('updates a theme and shows the list the server answered', async () => {
		const sent = stubFetch(({ method }) => answer(method === 'POST' ? [installed[0]!, theme('Beta', { version: '2.0' })] : installed));

		printBoot();
		await mountScreen(ThemesApp, routes);
		await vi.waitFor(() => expect(document.querySelectorAll('[data-theme]')).toHaveLength(3));

		button('Update', card('Beta')).click();

		await vi.waitFor(() => expect(sent.some((request) => request.method === 'POST')).toBe(true));
		expect(sent.find((request) => request.method === 'POST')!.url).toContain('flexify-dashboard/v1/themes/Beta/update');
		// No second read: the answer of the write is the new list.
		await vi.waitFor(() => expect(document.querySelectorAll('[data-theme]')).toHaveLength(2));
		expect(sent.filter((request) => request.method === 'GET')).toHaveLength(1);
		expect(card('Beta').textContent).not.toContain('Update to');
	});

	it('searches WordPress.org on the add tab and marks what is installed', async () => {
		const sent = stubFetch(({ url }) =>
			url.includes('themes/repository')
				? [
						{ slug: 'Alpha', name: 'Alpha', version: '1.0', author: 'WordPress', description: '', screenshot: '', rating: 90, installs: 1000, preview_url: '', installed: true },
						{ slug: 'delta', name: 'Delta', version: '1.0', author: 'Someone', description: 'New.', screenshot: '', rating: 80, installs: 10, preview_url: '', installed: false },
					]
				: answer(installed),
		);

		printBoot();
		await mountScreen(ThemesApp, routes, { path: '/add' });
		await vi.waitFor(() => expect(document.querySelector('[data-testid="repository-themes"]')).not.toBeNull());

		const found = [...document.querySelectorAll('[data-testid="repository-themes"] li')];

		expect(sent.some((request) => request.url.includes('themes/repository'))).toBe(true);
		expect(found[0]!.textContent).toContain('Installed');
		expect([...found[1]!.querySelectorAll('button')].some((element) => element.textContent?.trim() === 'Install')).toBe(true);
	});
});
