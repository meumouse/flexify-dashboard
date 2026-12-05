import { expect, test, type Page } from '@playwright/test';

/**
 * A screen's own address answers with the screen as data when the shell asks for it (the
 * `X-Flexify-Screen` header): what the page would have printed, and nothing around it. This is what
 * the shell starts a screen from when it shows it without loading a document.
 */

const HEADER = { 'X-Flexify-Screen': '1' };

/** The blocks the shell draws itself from, which every answer carries. */
const SHELL_BLOCKS = ['fd-admin-menu', 'fd-admin-bar', 'fd-admin-notices', 'fd-screen'];

const ask = (page: Page, path: string) => page.request.get(`/wp-admin/${path}`, { headers: HEADER, maxRedirects: 0 });

const SCREENS = [
	{ path: 'users.php', entry: 'entries/users.ts', mount: 'fd-users-page', blocks: ['fd-users-page-data'] },
	{ path: 'upload.php', entry: 'entries/media.ts', mount: 'fd-media-page', blocks: ['fd-media-page-data'] },
	{ path: 'edit-comments.php', entry: 'entries/comments.ts', mount: 'fd-comments-page', blocks: [] },
	{ path: 'index.php', entry: 'entries/dashboard.ts', mount: 'fd-dashboard-page', blocks: ['fd-dashboard-widgets'] },
	{ path: 'options-general.php', entry: 'entries/site-settings.ts', mount: 'fd-site-settings-page', blocks: ['fd-site-settings-page-data'] },
	// Menu pages of the plugin's own, which are not captured by ModernScreen.
	{ path: 'admin.php?page=flexify-dashboard-settings', entry: 'entries/settings.ts', mount: 'fd-settings-app', blocks: [] },
	{ path: 'admin.php?page=plugin-manager', entry: 'entries/plugins.ts', mount: 'fd-plugins-page', blocks: ['fd-plugins-data'] },
];

for (const screen of SCREENS) {
	test(`${screen.path} answers with the screen as data`, async ({ page }) => {
		const response = await ask(page, screen.path);

		expect(response.status()).toBe(200);
		expect(response.headers()['content-type']).toContain('application/json');

		// `json()` parses the whole body: anything echoed before the answer fails here.
		const data = await response.json();

		expect(data.entry).toBe(screen.entry);
		expect(data.mount).toBe(screen.mount);
		expect(Object.keys(data.json)).toEqual(expect.arrayContaining([...SHELL_BLOCKS, ...screen.blocks]));
		expect(data.title).toContain('WordPress');
		expect(data.rest_nonce).toMatch(/^[a-f0-9]{10}$/);
		expect(Array.isArray(data.json['fd-admin-menu'])).toBe(true);
		expect(data.json['fd-admin-menu'].length).toBeGreaterThan(0);
	});
}

test('the script attributes of a screen travel as data', async ({ page }) => {
	const data = await (await ask(page, 'edit.php?post_type=page')).json();

	expect(data.entry).toBe('entries/posts.ts');
	expect(Object.keys(data.attrs)).toEqual(expect.arrayContaining(['supports_categories', 'supports_tags', 'post_statuses']));
	expect(Array.isArray(JSON.parse(data.attrs.post_statuses))).toBe(true);
});

test('a redirect is answered as an address, fragment included', async ({ page }) => {
	const response = await ask(page, 'user-new.php');

	expect(response.status()).toBe(200);
	expect((await response.json()).redirect).toMatch(/users\.php#\/new$/);
});

test('a screen the panel does not draw answers with its page, as always', async ({ page }) => {
	for (const path of ['users.php?fd_classic=1', 'post-new.php?post_type=page']) {
		const response = await ask(page, path);

		expect(response.headers()['content-type'], path).toContain('text/html');
	}
});

test('without the header the page is the page', async ({ page }) => {
	const response = await page.request.get('/wp-admin/users.php');

	expect(response.headers()['content-type']).toContain('text/html');
	expect(await response.text()).toContain('id="fd-users-page"');
});
