import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { button, mountForTest, printBootPage, settle, stubFetch } from '@/modules/users/testing';
import PluginsApp from './PluginsApp.vue';
import { filterExtensions, formatInstalls, initialsOf, isInstalled, keepAdminLinks, pluginPath, PLUGINS_SCRIPT_ID, repositoryUrl, requirementBadge, repoIcon, siteHost, starFill, starsOf, type Extension, type RepoPlugin, type Plugin } from './plugins';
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

/** One MeuMouse.com extension as `flexify-dashboard/v1/extensions` lists it. */
const extension = (overrides: Partial<Extension> & Pick<Extension, 'slug' | 'name'>): Extension => ({
	description: '',
	category: '',
	distribution: 'licensed',
	version: '1.0.0',
	requires: '6.0',
	requires_php: '8.1',
	homepage: '',
	purchase_url: '',
	logo_url: '',
	installed: false,
	active: false,
	file: '',
	installed_version: '',
	installable: false,
	...overrides,
});

const extensions: Extension[] = [
	extension({ slug: 'wc-bling-erp', name: 'Bling ERP para WooCommerce', description: 'Sincroniza pedidos e estoque com o Bling.', purchase_url: 'https://meumouse.com/plugins/bling/' }),
	extension({ slug: 'wc-flexify-checkout', name: 'Flexify Checkout para WooCommerce', distribution: 'free', installable: true }),
	extension({ slug: 'joinotify', name: 'Joinotify', installed: true, active: true, file: 'joinotify/joinotify.php', installed_version: '1.4.0' }),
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

	if (url.includes('/extensions')) {
		return { items: extensions, stale: false, fetched_at: 0 };
	}

	return url.includes('plugin/information/') ? information : { success: true, plugins: Object.fromEntries(installed.map((item) => [item.slug, item])) };
};

const row = (file: string) => document.querySelector<HTMLElement>(`[data-fd-plugin="${file}"]`)!;

/** Open a card's "Manage" menu; its items are drawn only while it is open. */
async function manage(name: string, file: string): Promise<void> {
	button(`Manage ${name}`, row(file)).click();
	await settle();
}

/** The items of the menu that is open. */
const menuItems = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];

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

describe('required plugins', () => {
	const required = { slug: 'woocommerce', name: 'WooCommerce', installed: true, active: true };

	it('names an active requirement, and says in words what an unmet one lacks', () => {
		expect(requirementBadge(required)).toEqual({ label: 'WooCommerce', tone: 'success' });
		expect(requirementBadge({ ...required, active: false })).toEqual({ label: 'WooCommerce (inactive)', tone: 'warning' });
		expect(requirementBadge({ ...required, installed: false, active: false })).toEqual({ label: 'WooCommerce (not installed)', tone: 'danger' });
	});

	it('lists them on the card of the plugin that requires them, and on no other', async () => {
		const dependent = { ...plugin('Shop Add-on', 'shop-addon/shop-addon.php', 'shop-addon', false), requires_plugins: [required, { slug: 'missing', name: 'missing', installed: false, active: false }] };

		document.body.insertAdjacentHTML(
			'beforeend',
			`<script type="application/json" id="${PLUGINS_SCRIPT_ID}">${JSON.stringify({ [installed[0].slug]: installed[0], [dependent.slug]: dependent })}</script>`,
		);

		await mountForTest(PluginsApp, routes);

		const list = (file: string) => row(file).querySelector('[data-fd-requires]');

		expect(list(installed[0].slug)).toBeNull();
		expect(list(dependent.slug)?.textContent).toContain('WooCommerce');
		expect(list(dependent.slug)?.textContent).toContain('missing (not installed)');
	});
});

describe('plugins screen', () => {
	it('counts what is installed, active and waiting for an update', async () => {
		stubFetch(respond);
		await mountForTest(PluginsApp, routes);

		const tabs = [...document.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent?.replace(/\s+/g, ' ').trim());

		expect(tabs).toEqual(['Installed 2', 'Active 1', 'Inactive 1', 'Updates 1', 'MeuMouse.com', 'WordPress.org']);
	});

	it('deactivates the plugin that is on', async () => {
		const sent = stubFetch(respond);

		await mountForTest(PluginsApp, routes);
		// The card's switch says whether the plugin is on; turning it off deactivates it.
		button('WooCommerce is active', row('woocommerce/woocommerce.php')).click();
		await settle();

		const writes = sent.filter((request) => request.method !== 'GET');

		expect(writes).toHaveLength(1);
		expect(writes[0].url).toMatch(/plugin\/deactivate\/woocommerce(\?|$)/);
	});

	it('offers an update only to the plugin that has one', async () => {
		stubFetch(respond);
		await mountForTest(PluginsApp, routes);

		await manage('WooCommerce', 'woocommerce/woocommerce.php');
		expect(menuItems().some((item) => item.textContent?.includes('Update'))).toBe(false);

		document.body.click();
		await settle();

		await manage('Yoast SEO', 'wordpress-seo/wp-seo.php');
		expect(menuItems().some((item) => item.textContent?.trim() === 'Update to 2.0.0')).toBe(true);
	});

	it('says on the card that a new version is out, and updates the plugin from there', async () => {
		const calls = stubFetch(respond);
		await mountForTest(PluginsApp, routes);

		const notice = (file: string) => row(file).querySelector('[data-fd-update]');

		expect(notice('woocommerce/woocommerce.php')).toBeNull();
		expect(notice('wordpress-seo/wp-seo.php')?.textContent).toContain('Version 2.0.0 available');

		button('Update Yoast SEO now', row('wordpress-seo/wp-seo.php')).click();
		await settle();

		const writes = calls.filter((call) => call.method === 'POST');

		expect(writes).toHaveLength(1);
		expect(writes[0].url).toMatch(/plugin\/update\/wordpress-seo(\?|$)/);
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

	it('lists the links the plugin adds, with their words, under Manage', async () => {
		stubFetch(respond);
		await mountForTest(PluginsApp, routes);

		await manage('WooCommerce', 'woocommerce/woocommerce.php');

		const links = menuItems().filter((item) => item.tagName === 'A');
		const settings = links.find((link) => link.textContent?.trim() === 'Settings');
		const docs = links.find((link) => link.textContent?.trim() === 'Docs & guides');

		expect(settings?.getAttribute('href')).toBe('admin.php?page=wc-settings');
		expect(docs?.getAttribute('target')).toBe('_blank');
	});

	it('opens "View details" from the Manage menu of the card', async () => {
		stubFetch(respond);
		await mountForTest(PluginsApp, routes);

		await manage('WooCommerce', 'woocommerce/woocommerce.php');
		button('View details').click();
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
		// The only request is for what other plugins print under a row, which the list does not wait for.
		expect(fetch.mock.calls.filter(([url]) => !String(url).includes('flexify-dashboard-fragments'))).toEqual([]);
	});
});

describe('the ways to add a plugin', () => {
	it('offers an upload and the WordPress.org directory, which opens on the featured plugins', async () => {
		const sent = stubFetch(respond);

		await mountForTest(PluginsApp, routes);
		button('Add plugin').click();
		await settle();

		expect([...document.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent?.trim())).toEqual(['Upload plugin', 'Search WordPress.org']);

		button('Search WordPress.org').click();
		await settle();

		expect(document.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toContain('WordPress.org');
		expect(document.body.textContent).toContain('Featured plugins');
		expect(sent.some((request) => request.url.includes('api.wordpress.org') && request.url.includes('request%5Bbrowse%5D=featured'))).toBe(true);
	});

	it('asks the directory for the featured plugins with nothing typed, and for the search otherwise', () => {
		expect(repositoryUrl('').searchParams.get('request[browse]')).toBe('featured');
		expect(repositoryUrl('').searchParams.has('request[search]')).toBe(false);
		expect(repositoryUrl(' seo ').searchParams.get('request[search]')).toBe('seo');
		expect(repositoryUrl('seo').searchParams.has('request[browse]')).toBe(false);
	});

	it('asks the directory for the page it was given, and for the first one when given nonsense', () => {
		expect(repositoryUrl('seo').searchParams.get('request[page]')).toBe('1');
		expect(repositoryUrl('seo', 3).searchParams.get('request[page]')).toBe('3');
		expect(repositoryUrl('seo', -2).searchParams.get('request[page]')).toBe('1');
		expect(repositoryUrl('seo', Number.NaN).searchParams.get('request[page]')).toBe('1');
	});

	it('walks the pages of a directory search, and keeps the page in the address', async () => {
		const result = (page: number): RepoPlugin => ({ slug: `seo-${page}`, name: `SEO ${page}`, short_description: '', author: 'Someone', version: '1.0.0' });
		const sent = stubFetch((request) => {
			if (!request.url.includes('api.wordpress.org')) {
				return respond(request);
			}

			const page = Number(new URL(request.url).searchParams.get('request[page]'));

			return { info: { page, pages: 3, results: 30 }, plugins: [result(page)] };
		});

		const { router } = await mountForTest(PluginsApp, routes, '/?view=add&search=seo');
		await settle();

		expect(document.querySelector('[data-fd-repo-plugin="seo-1"]')).not.toBeNull();

		button('Page 2').click();
		await settle();

		expect(router.currentRoute.value.query.page).toBe('2');
		expect(sent.some((request) => request.url.includes('request%5Bpage%5D=2'))).toBe(true);
		expect(document.querySelector('[data-fd-repo-plugin="seo-2"]')).not.toBeNull();
		expect(document.querySelector('[data-fd-repo-plugin="seo-1"]')).toBeNull();
		expect(button('Page 2').getAttribute('aria-current')).toBe('page');
	});
});

describe('MeuMouse.com extensions', () => {
	it('lists the catalog, with what each one can do on this site', async () => {
		stubFetch(respond);
		await mountForTest(PluginsApp, routes, '/?view=meumouse');

		const card = (slug: string) => document.querySelector<HTMLElement>(`[data-fd-extension="${slug}"]`)!;

		// Licensed: bought on its page.
		expect(card('wc-bling-erp').textContent).toContain('Sincroniza pedidos e estoque com o Bling.');
		expect(card('wc-bling-erp').querySelector('a[target="_blank"][href="https://meumouse.com/plugins/bling/"]')).not.toBeNull();
		// Free with a package: installed from here.
		expect(button('Install Flexify Checkout para WooCommerce', card('wc-flexify-checkout'))).toBeTruthy();
		// Already here: switched on or off.
		expect(button('Joinotify is active', card('joinotify')).getAttribute('aria-checked')).toBe('true');
	});

	it('installs a free extension by its slug, never by an address from the page', async () => {
		const sent = stubFetch(respond);

		await mountForTest(PluginsApp, routes, '/?view=meumouse');
		button('Install Flexify Checkout para WooCommerce').click();
		await settle();

		const writes = sent.filter((request) => request.method !== 'GET');

		expect(writes).toHaveLength(1);
		expect(writes[0].url).toMatch(/extensions\/install\/wc-flexify-checkout$/);
		expect(writes[0].body).toBeFalsy();
	});

	it('finds an extension by its name, description or category', () => {
		expect(filterExtensions(extensions, 'bling').map((item) => item.slug)).toEqual(['wc-bling-erp']);
		expect(filterExtensions(extensions, 'estoque').map((item) => item.slug)).toEqual(['wc-bling-erp']);
		expect(filterExtensions(extensions, '')).toHaveLength(3);
	});

	it('names a site by its host and an extension without a logo by its initials', () => {
		expect(siteHost('https://www.meumouse.com/plugins/bling/')).toBe('meumouse.com');
		expect(siteHost('not a url')).toBe('');
		expect(initialsOf('Bling ERP para WooCommerce')).toBe('BE');
		expect(initialsOf('Joinotify')).toBe('J');
	});
});

describe('star ratings', () => {
	it('turns a rating out of a hundred into stars to one decimal', () => {
		expect(starsOf(92)).toBe(4.6);
		expect(starsOf(100)).toBe(5);
		expect(starsOf(null)).toBe(0);
		expect(starsOf(140)).toBe(5);
	});

	it('fills each star up to the rating', () => {
		expect([1, 2, 3, 4, 5].map((index) => starFill(4.6, index))).toEqual([1, 1, 1, 1, expect.closeTo(0.6)]);
		expect([1, 2, 3].map((index) => starFill(1.5, index))).toEqual([1, 0.5, 0]);
	});
});

describe('directory icons', () => {
	const found = (icons?: Record<string, string>): RepoPlugin => ({ slug: 'x', name: 'X', short_description: '', author: '', version: '1.0', icons });

	it('picks the sharpest icon a directory plugin has', () => {
		expect(repoIcon(found({ '1x': 'a.png', '2x': 'b.png' }))).toBe('b.png');
		expect(repoIcon(found({ svg: 'c.svg', '1x': 'a.png' }))).toBe('c.svg');
		expect(repoIcon(found({ default: 'd.png' }))).toBe('d.png');
		expect(repoIcon(found())).toBe('');
	});
});

describe('deleting a plugin', () => {
	it('marks the card busy and takes no other action on it until the delete ends', async () => {
		let finish: () => void = () => {};
		const pending = new Promise<void>((resolve) => (finish = resolve));

		vi.stubGlobal(
			'fetch',
			vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
				if (init?.method === 'DELETE') {
					await pending;
				}

				return new Response(JSON.stringify(respond({ url: String(input), method: init?.method ?? 'GET' })), { status: 200, headers: { 'Content-Type': 'application/json' } });
			}),
		);

		await mountForTest(PluginsApp, routes);
		await manage('Yoast SEO', 'wordpress-seo/wp-seo.php');
		menuItems()
			.find((item) => item.textContent?.trim() === 'Delete')!
			.click();
		await settle();

		// The confirmation's own "Delete" is the last button of that name on the page.
		const confirmButtons = [...document.querySelectorAll<HTMLButtonElement>('dialog[open] button')].filter((item) => item.textContent?.trim() === 'Delete');
		confirmButtons[confirmButtons.length - 1].click();
		await settle();

		const card = row('wordpress-seo/wp-seo.php');

		expect(card.getAttribute('aria-busy')).toBe('true');
		expect(card.querySelector('[data-fd-component="deleting-overlay"]')?.textContent).toContain('Deleting Yoast SEO');
		expect([...card.querySelectorAll('[inert]')]).toHaveLength(2);

		finish();
		await settle();
	});
});
