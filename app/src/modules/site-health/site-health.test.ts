import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubFetch, typeInto } from '@/modules/users/testing';
import { cleanScreen, mountScreen, printBoot } from '@/../tests/screen';
import type { HealthResult } from '@/shared/wp/siteHealth';
import SiteHealthApp from './SiteHealthApp.vue';
import { SITE_HEALTH_BOOT_ID, type SiteHealthScreen } from './screen';

const result = (test: string, status: HealthResult['status']): HealthResult => ({ test, label: `Test ${test}`, status, badge: 'Security', description: `<p>About ${test}</p>`, actions: '' });

const base = { status_url: 'https://site.test/wp-admin/site-health.php', info_url: 'https://site.test/wp-admin/site-health.php?tab=debug', ajax_url: '', count_nonce: 'n' };
const blank = [{ path: '/', component: { template: '<i />' } }];

const print = (screen: SiteHealthScreen) => printBoot(`<script type="application/json" id="${SITE_HEALTH_BOOT_ID}">${JSON.stringify(screen)}</script>`);
const group = (status: string) => document.querySelector(`[data-group="${status}"]`);

afterEach(() => {
	vi.unstubAllGlobals();
	cleanScreen();
});

describe('site health status', () => {
	it('groups what came with the page, critical first, and gives the verdict', async () => {
		print({ ...base, view: 'status', results: [result('a', 'good'), result('b', 'critical'), result('c', 'recommended')], pending: [] });
		await mountScreen(SiteHealthApp, blank);

		expect([...document.querySelectorAll('[data-group]')].map((element) => element.getAttribute('data-group'))).toEqual(['critical', 'recommended', 'good']);
		expect(group('critical')?.textContent).toContain('1 critical issue');
		expect(document.querySelector('[data-testid="health-verdict"]')?.textContent).toBe('Should be improved');
	});

	it('runs the slow tests from the browser and adds each to its group', async () => {
		const sent = stubFetch(({ url }) => (url.includes('loopback') ? { test: 'loopback', label: 'Loopback', status: 'good', badge: { label: 'Performance' }, description: '', actions: '' } : null));

		print({ ...base, view: 'status', results: [result('a', 'good')], pending: [{ id: 'loopback', label: 'Loopback', url: 'https://site.test/wp-json/wp-site-health/v1/tests/loopback-requests' }] });
		await mountScreen(SiteHealthApp, blank);

		await vi.waitFor(() => expect(group('good')?.textContent).toContain('2 passed tests'));
		expect(sent[0]!.url).toContain('wp-site-health/v1/tests/loopback-requests');
		expect(document.querySelector('[data-testid="health-verdict"]')?.textContent).toBe('Good');
	});

	it('counts a slow test that fails to answer as something to look at, not as passed', async () => {
		vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 500 })));

		print({ ...base, view: 'status', results: [], pending: [{ id: 'dotorg', label: 'WordPress.org', url: 'https://site.test/wp-json/wp-site-health/v1/tests/dotorg-communication' }] });
		await mountScreen(SiteHealthApp, blank);

		await vi.waitFor(() => expect(group('recommended')?.textContent).toContain('WordPress.org'));
		expect(group('good')).toBeNull();
	});
});

describe('site health info', () => {
	const sections = [
		{ id: 'wp-core', label: 'WordPress', description: '', fields: [{ id: 'version', label: 'Version', value: '7.1.5' }] },
		{ id: 'wp-server', label: 'Server', description: '', fields: [{ id: 'php_version', label: 'PHP version', value: '8.2.29' }] },
	];

	it('lists the sections and narrows them by a search over labels and values', async () => {
		print({ ...base, view: 'info', sections, report: 'report', sizes_url: '' });
		await mountScreen(SiteHealthApp, blank);

		expect(document.querySelectorAll('[data-section]')).toHaveLength(2);

		typeInto(document.querySelector<HTMLInputElement>('[data-testid="health-info"] input')!, '8.2');

		await vi.waitFor(() => expect([...document.querySelectorAll('[data-section]')].map((element) => element.getAttribute('data-section'))).toEqual(['wp-server']));
	});

	it('fills the folder sizes when the route answers them', async () => {
		stubFetch(() => ({ uploads_size: { size: '12 MB' } }));
		print({ ...base, view: 'info', sections: [{ id: 'wp-paths-sizes', label: 'Directories and Sizes', description: '', fields: [{ id: 'uploads_size', label: 'Uploads directory size', value: 'Loading…' }] }], report: '', sizes_url: 'https://site.test/wp-json/wp-site-health/v1/directory-sizes' });
		await mountScreen(SiteHealthApp, blank);

		await vi.waitFor(() => expect(document.querySelector('[data-section="wp-paths-sizes"]')?.textContent).toContain('12 MB'));
	});
});
