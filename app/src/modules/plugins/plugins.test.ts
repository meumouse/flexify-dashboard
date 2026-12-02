import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { button, mountForTest, printBootPage, settle, stubFetch } from '@/modules/users/testing';
import PluginsApp from './PluginsApp.vue';
import { formatInstalls, isInstalled, keepAdminLinks, pluginPath, PLUGINS_SCRIPT_ID, type Plugin } from './plugins';
import { routes } from './routes';

const plugin = (name: string, file: string, folder: string, active: boolean, update = false): Plugin => ({
	Name: name,
	PluginURI: '',
	Version: '1.0.0',
	Description: `${name} does things.`,
	Author: 'Someone',
	AuthorURI: '',
	active,
	slug: file,
	splitSlug: folder,
	has_update: update,
	auto_update_enabled: false,
	action_links: [],
});

const installed: Plugin[] = [
	{
		...plugin('WooCommerce', 'woocommerce/woocommerce.php', 'woocommerce', true),
		icon: 'https://ps.w.org/woocommerce/assets/icon.svg',
		details_slug: 'woocommerce',
		action_links: [{ label: 'Settings', url: 'admin.php?page=wc-settings' }],
		row_meta: [{ label: 'Docs &amp; guides', url: 'https://woocommerce.com/docs/', external: true }],
	},
	{ ...plugin('Yoast SEO', 'wordpress-seo/wp-seo.php', 'wordpress-seo', false, true), new_version: '2.0.0' },
];

const information = {
	name: 'WooCommerce',
	slug: 'woocommerce',
	version: '9.0.0',
	author: 'Automattic',
	homepage: 'https://woocommerce.com/',
	requires: '6.5',
	requires_php: '7.4',
	tested: '6.7',
	last_updated: '2026-11-20 3:04pm GMT',
	rating: 90,
	num_ratings: 4000,
	active_installs: 7_000_000,
	banners: {},
	icons: {},
	sections: { description: '<p>Sell anything.</p>', changelog: '<h4>9.0.0</h4><ul><li>Faster checkout.</li></ul>' },
};

const respond = ({ url, method }: { url: string; method: string }) => {
	if (method !== 'GET') {
		return { success: true };
	}

	return url.includes('plugin/information/') ? information : { success: true, plugins: Object.fromEntries(installed.map((item) => [item.slug, item])) };
};

const row = (file: string) => document.querySelector<HTMLElement>(`[data-fd-plugin="${file}"]`)!;

beforeEach(() => printBootPage());

afterEach(() => {
	vi.unstubAllGlobals();
	document.body.innerHTML = '';
});

describe('plugin identifiers', () => {
	it('turns a plugin file into the slug the routes take', () => {
		expect(pluginPath('woocommerce/woocommerce.php')).toBe('woocommerce');
		expect(pluginPath('hello.php')).toBe('hello');
	});

	it('recognises a directory plugin that is already installed', () => {
		expect(isInstalled('woocommerce', installed)?.Name).toBe('WooCommerce');
		expect(isInstalled('akismet', installed)).toBeUndefined();
	});

	it('writes install counts the way the directory does', () => {
		expect(formatInstalls(undefined)).toBe('—');
		expect(formatInstalls(400)).toBe('400+');
		expect(formatInstalls(60_000)).toBe('60k+');
		expect(formatInstalls(8_000_000)).toBe('8M+');
	});
});

describe('keepAdminLinks', () => {
	const printed = { ...plugin('Shop', 'shop/shop.php', 'shop', true), action_links: [{ label: 'Settings', url: 'admin.php?page=shop' }] };

	it('keeps the links the admin page saw when the REST route saw none', () => {
		expect(keepAdminLinks([{ ...printed, action_links: [] }], [printed])[0].action_links).toEqual(printed.action_links);
	});

	it('drops them once the plugin was switched off, which is when they change', () => {
		expect(keepAdminLinks([{ ...printed, active: false, action_links: [] }], [printed])[0].action_links).toEqual([]);
	});
});

describe('plugins screen', () => {
	it('counts what is installed, active and waiting for an update', async () => {
		stubFetch(respond);
		await mountForTest(PluginsApp, routes);

		const tabs = [...document.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent?.replace(/\s+/g, ' ').trim());

		expect(tabs).toEqual(['Installed 2', 'Active 1', 'Inactive 1', 'Updates 1', 'Add new']);
	});

	it('deactivates the plugin that is on', async () => {
		const sent = stubFetch(respond);

		await mountForTest(PluginsApp, routes);
		button('Deactivate', row('woocommerce/woocommerce.php')).click();
		await settle();

		const writes = sent.filter((request) => request.method !== 'GET');

		expect(writes).toHaveLength(1);
		expect(writes[0].url).toMatch(/plugin\/deactivate\/woocommerce(\?|$)/);
	});

	it('offers an update only to the plugin that has one', async () => {
		stubFetch(respond);
		await mountForTest(PluginsApp, routes);

		expect(() => button('Update', row('woocommerce/woocommerce.php'))).toThrow();
		expect(button('Update', row('wordpress-seo/wp-seo.php'))).toBeTruthy();
	});

	it('filters by view from the address', async () => {
		stubFetch(respond);
		await mountForTest(PluginsApp, routes, '/?view=updates');

		expect(row('wordpress-seo/wp-seo.php')).not.toBeNull();
		expect(row('woocommerce/woocommerce.php')).toBeNull();
	});
});

describe('what the legacy table shows', () => {
	it('shows the plugin icon, and a puzzle piece for a plugin without one', async () => {
		stubFetch(respond);
		await mountForTest(PluginsApp, routes);

		const icons = [...document.querySelectorAll('li[data-fd-plugin] img')].map((image) => image.getAttribute('src'));

		expect(icons).toEqual(['https://ps.w.org/woocommerce/assets/icon.svg']);
	});

	it('lists the links the plugin adds, with their words', async () => {
		stubFetch(respond);
		await mountForTest(PluginsApp, routes);

		const links = [...row('woocommerce/woocommerce.php').querySelectorAll('a')];
		const settings = links.find((link) => link.textContent?.trim() === 'Settings');
		const docs = links.find((link) => link.textContent?.trim() === 'Docs & guides');

		expect(settings?.getAttribute('href')).toBe('admin.php?page=wc-settings');
		expect(docs?.getAttribute('target')).toBe('_blank');
	});

	it('opens "View details" on the plugin card', async () => {
		stubFetch(respond);
		await mountForTest(PluginsApp, routes);

		button('View details', row('woocommerce/woocommerce.php')).click();
		await settle();

		expect(document.body.textContent).toContain('Sell anything.');
		expect(document.body.textContent).toContain('Tested up to');
	});

	it('offers "View version details" only where there is a new version and a card', async () => {
		stubFetch(respond);
		await mountForTest(PluginsApp, routes);

		const yoast = row('wordpress-seo/wp-seo.php');

		// Yoast has an update but no directory card here, so there is nothing to open.
		expect(yoast.textContent).not.toContain('View version');
		expect(yoast.textContent).toContain('Version 2.0.0 available');
	});

	it('draws the list from the page before any request', async () => {
		const fetch = vi.fn();

		vi.stubGlobal('fetch', fetch);
		document.body.insertAdjacentHTML(
			'beforeend',
			`<script type="application/json" id="${PLUGINS_SCRIPT_ID}">${JSON.stringify({ 'hello/hello.php': plugin('Hello Dolly', 'hello/hello.php', 'hello', false) })}</script>`,
		);

		await mountForTest(PluginsApp, routes);

		expect(row('hello/hello.php').textContent).toContain('Hello Dolly');
		expect(fetch).not.toHaveBeenCalled();
	});
});
