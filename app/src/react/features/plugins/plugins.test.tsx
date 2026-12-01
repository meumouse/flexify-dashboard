import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppProviders } from '@/react/app/AppProviders';
import { PluginsList } from '@/react/features/plugins/PluginsList';
import { formatInstalls, isInstalled } from '@/react/features/plugins/PluginRepository';
import { keepAdminLinks, pluginPath, readPrintedPlugins, PLUGINS_SCRIPT_ID, type Plugin } from '@/react/features/plugins/queries';
import type { WpData } from '@/react/types/wordpress';

const wpData: WpData = {
	pluginBase: '',
	restBase: 'https://site.test/wp-json/',
	restNonce: 'nonce-1',
	adminUrl: 'https://site.test/wp-admin/',
	loginUrl: '',
	siteUrl: 'https://site.test/',
	userId: 1,
	userName: 'Maria',
	userEmail: '',
	userRoles: ['administrator'],
	canManageOptions: true,
	currentUser: null,
	settings: {},
	page: {},
};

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

const installed = [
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

const stubFetch = (onWrite?: (url: string, method: string) => void) =>
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			const url = String(input);

			if (init?.method && init.method !== 'GET') {
				onWrite?.(url, init.method);

				return new Response(JSON.stringify({ success: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
			}

			if (url.includes('plugin/information/')) {
				return new Response(JSON.stringify(information), { status: 200, headers: { 'Content-Type': 'application/json' } });
			}

			return new Response(JSON.stringify({ success: true, plugins: Object.fromEntries(installed.map((item) => [item.slug, item])) }), {
				status: 200,
				headers: { 'Content-Type': 'application/json' },
			});
		})
	);

const renderList = () =>
	render(
		<AppProviders wpData={wpData}>
			<MemoryRouter>
				<PluginsList />
			</MemoryRouter>
		</AppProviders>
	);

afterEach(() => {
	vi.unstubAllGlobals();
	window.localStorage.clear();
	document.getElementById(PLUGINS_SCRIPT_ID)?.remove();
});

describe('plugin identifiers', () => {
	it('escapes the slash in a plugin file so the route sees one segment', () => {
		expect(pluginPath('woocommerce/woocommerce.php')).toBe('woocommerce%2Fwoocommerce.php');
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

describe('plugins screen', () => {
	it('counts what is installed, active and waiting for an update', async () => {
		stubFetch();
		renderList();

		// The count is its own element inside the tab, so the name reads "Installed2".
		expect(await screen.findByRole('tab', { name: /^Installed\s*2$/ })).toBeInTheDocument();
		expect(screen.getByRole('tab', { name: /^Active\s*1$/ })).toBeInTheDocument();
		expect(screen.getByRole('tab', { name: /^Updates\s*1$/ })).toBeInTheDocument();
	});

	it('deactivates the plugin that is on', async () => {
		const user = userEvent.setup();
		const writes: string[] = [];

		stubFetch((url) => writes.push(url));
		renderList();

		const row = (await screen.findByText('WooCommerce')).closest('li') as HTMLElement;
		await user.click(within(row).getByRole('button', { name: 'Deactivate' }));

		await waitFor(() => expect(writes).toHaveLength(1));
		expect(writes[0]).toContain('plugin/deactivate/woocommerce%2Fwoocommerce.php');
	});

	it('offers an update only to the plugin that has one', async () => {
		stubFetch();
		renderList();

		const woo = (await screen.findByText('WooCommerce')).closest('li') as HTMLElement;
		const yoast = screen.getByText('Yoast SEO').closest('li') as HTMLElement;

		expect(within(woo).queryByRole('button', { name: 'Update' })).toBeNull();
		expect(within(yoast).getByRole('button', { name: 'Update' })).toBeInTheDocument();
	});
});

describe('what the legacy table shows', () => {
	it('shows the plugin icon, and a puzzle piece for a plugin without one', async () => {
		stubFetch();
		const { container } = renderList();

		await screen.findByText('WooCommerce');

		const icons = [...container.querySelectorAll('li img')].map((image) => image.getAttribute('src'));
		expect(icons).toEqual(['https://ps.w.org/woocommerce/assets/icon.svg']);
	});

	it('lists the links the plugin adds, with their words', async () => {
		stubFetch();
		renderList();

		const row = (await screen.findByText('WooCommerce')).closest('li') as HTMLElement;

		expect(within(row).getByRole('link', { name: 'Settings' })).toHaveAttribute('href', 'admin.php?page=wc-settings');
		expect(within(row).getByRole('link', { name: 'Docs & guides' })).toHaveAttribute('target', '_blank');
	});

	it('opens "View details" on the plugin card', async () => {
		const user = userEvent.setup();
		stubFetch();
		renderList();

		const row = (await screen.findByText('WooCommerce')).closest('li') as HTMLElement;
		await user.click(within(row).getByRole('button', { name: 'View details' }));

		expect(await screen.findByText('Sell anything.')).toBeInTheDocument();
		expect(screen.getByText('Tested up to')).toBeInTheDocument();
	});

	it('offers "View version details" only where there is a new version and a card', async () => {
		stubFetch();
		renderList();

		const yoast = (await screen.findByText('Yoast SEO')).closest('li') as HTMLElement;

		// Yoast has an update but no directory card here, so there is nothing to open.
		expect(within(yoast).queryByRole('button', { name: /View version/ })).toBeNull();
		expect(within(yoast).getByText('Version 2.0.0 available')).toBeInTheDocument();
	});

	it('draws the list from the page before any request', async () => {
		const script = document.createElement('script');
		script.type = 'application/json';
		script.id = PLUGINS_SCRIPT_ID;
		script.textContent = JSON.stringify({ 'hello/hello.php': plugin('Hello Dolly', 'hello/hello.php', 'hello', false) });
		document.body.appendChild(script);

		expect(readPrintedPlugins().map((item) => item.Name)).toEqual(['Hello Dolly']);

		const fetch = vi.fn();
		vi.stubGlobal('fetch', fetch);
		renderList();

		expect(await screen.findByText('Hello Dolly')).toBeInTheDocument();
		expect(fetch).not.toHaveBeenCalled();
	});
});

describe('keepAdminLinks', () => {
	const printed = { ...plugin('Shop', 'shop/shop.php', 'shop', true), action_links: [{ label: 'Settings', url: 'admin.php?page=shop' }] };

	it('keeps the links the admin page saw when the REST route saw none', () => {
		const fresh = { ...printed, action_links: [] };

		expect(keepAdminLinks([fresh], [printed])[0].action_links).toEqual(printed.action_links);
	});

	it('drops them once the plugin was switched off, which is when they change', () => {
		const fresh = { ...printed, active: false, action_links: [] };

		expect(keepAdminLinks([fresh], [printed])[0].action_links).toEqual([]);
	});
});
