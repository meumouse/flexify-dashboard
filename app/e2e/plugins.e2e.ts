import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wp } from './support/wp';

/**
 * The plugins screen: the installed plugins as cards drawn from the page, the views in the address, a
 * plugin switched on and off from its card, the two ways to add one, and the MeuMouse.com extensions.
 * Only the sample plugin the fixture writes is switched — never WooCommerce or this plugin, which the
 * rest of the suite runs on.
 *
 * WordPress.org and the MDS catalog are outside services: their answers are stubbed here, so what is
 * tested is this screen, not their uptime. The PHP route of the catalog is checked by its own tests.
 */

const ROOT = '#fd-plugins-page';
const PAGE = 'admin.php?page=plugin-manager';
const SAMPLE_NAME = 'E2E Sample Plugin';

/** Featured plugins as the WordPress.org directory answers them. */
const FEATURED = {
	plugins: [
		{ slug: 'e2e-featured', name: 'E2E Featured', short_description: 'A featured plugin.', author: 'E2E', version: '1.2.3', rating: 90, active_installs: 1000, icons: {}, homepage: 'https://example.org/e2e-featured' },
	],
};

/** The MeuMouse.com extensions as `flexify-dashboard/v1/extensions` answers them. */
const EXTENSIONS = {
	stale: false,
	fetched_at: 0,
	items: [
		{
			slug: 'wc-bling-erp', name: 'Bling ERP para WooCommerce', description: 'Sincroniza pedidos e estoque.', category: 'ERP', distribution: 'licensed', version: '1.2.0',
			requires: '7.0', requires_php: '8.1', homepage: '', purchase_url: 'https://meumouse.com/plugins/bling/', logo_url: '', installed: false, active: false, file: '', installed_version: '', installable: false,
		},
		{
			slug: 'wc-flexify-checkout', name: 'Flexify Checkout para WooCommerce', description: '', category: '', distribution: 'free', version: '6.0.0',
			requires: '6.0', requires_php: '8.1', homepage: '', purchase_url: '', logo_url: '', installed: false, active: false, file: '', installed_version: '', installable: true,
		},
	],
};

let sample = '';
let dependent = '';

test.beforeAll(() => {
	({ plugin: sample, dependent } = wp<{ plugin: string; dependent: string }>('admin', 'on'));
});

test.afterAll(() => {
	wp('admin', 'off');
});

test('the plugins screen renders the installed list, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, PAGE);
	await expect(page.getByRole('heading', { name: 'Plugins', level: 1 })).toBeVisible();
	await expect(page.locator(`[data-fd-plugin="${sample}"]`)).toBeVisible();
	await expect(page.getByRole('tab', { name: /^Installed/ })).toHaveAttribute('aria-selected', 'true');

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('a plugin is switched on and off from its card', async ({ page }) => {
	await openAdmin(page, PAGE);

	const card = page.locator(`[data-fd-plugin="${sample}"]`);
	const toggle = card.getByRole('switch', { name: `${SAMPLE_NAME} is active` });

	await expect(toggle).toHaveAttribute('aria-checked', 'false');
	await toggle.click();
	await expect(page.getByText('Plugin activated')).toBeVisible();
	await expect(toggle).toHaveAttribute('aria-checked', 'true');

	await toggle.click();
	await expect(page.getByText('Plugin deactivated')).toBeVisible();
	await expect(toggle).toHaveAttribute('aria-checked', 'false');
});

test('a card lists the plugins its plugin requires, and follows one being switched on', async ({ page }) => {
	await openAdmin(page, PAGE);

	const required = page.locator(`[data-fd-plugin="${dependent}"]`).getByRole('list', { name: 'Required plugins' });
	const toggle = page.locator(`[data-fd-plugin="${sample}"]`).getByRole('switch', { name: `${SAMPLE_NAME} is active` });

	await expect(required).toContainText(`${SAMPLE_NAME} (inactive)`);
	await expect(page.locator(`[data-fd-plugin="${sample}"] [data-fd-requires]`)).toHaveCount(0);

	await toggle.click();
	await expect(required).toContainText(SAMPLE_NAME);
	await expect(required).not.toContainText('(inactive)');
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);

	await toggle.click();
	await expect(required).toContainText(`${SAMPLE_NAME} (inactive)`);
});

test('the sidebar and the toolbar follow a plugin switched on and off, without a page load', async ({ page }) => {
	// Below this width the menu is behind a drawer or a sheet; what feeds it is the same.
	test.skip(page.viewportSize()!.width < 1024, 'The sidebar is on the page from 1024px.');

	await openAdmin(page, PAGE);

	const toggle = page.locator(`[data-fd-plugin="${sample}"]`).getByRole('switch', { name: `${SAMPLE_NAME} is active` });
	const menuItem = page.locator('[data-fd-component="app-shell"]').getByRole('link', { name: 'E2E Sample Menu' });
	const barNode = page.locator('#fd-wpadminbar').getByText('E2E Sample Node');

	// A page load would take this mark away.
	await page.evaluate(() => Object.assign(window, { fdSamePage: true }));
	await expect(menuItem).toHaveCount(0);
	await expect(barNode).toHaveCount(0);

	await toggle.click();
	await expect(menuItem).toBeVisible();
	await expect(barNode).toBeVisible();

	await toggle.click();
	await expect(menuItem).toHaveCount(0);
	await expect(barNode).toHaveCount(0);
	expect(await page.evaluate(() => (window as { fdSamePage?: boolean }).fdSamePage)).toBe(true);
});

test('Manage gathers what can be done to a plugin', async ({ page }) => {
	await openAdmin(page, PAGE);
	await page.locator(`[data-fd-plugin="${sample}"]`).getByRole('button', { name: `Manage ${SAMPLE_NAME}` }).click();

	await expect(page.getByRole('menuitem', { name: /auto-updates/ })).toBeVisible();
	await expect(page.getByRole('menuitem', { name: 'Delete' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('menuitem', { name: 'Delete' })).toBeHidden();
});

test('the view travels in the address', async ({ page }) => {
	await openAdmin(page, PAGE);
	await page.getByRole('tab', { name: /^Inactive/ }).click();

	await expect(page).toHaveURL(/view=inactive/);
	await expect(page.locator(`[data-fd-plugin="${sample}"]`)).toBeVisible();
	// Only switched-off plugins: no card in this view has its switch on.
	await expect(page.locator('[data-fd-plugin] [role="switch"][aria-checked="true"]')).toHaveCount(0);
});

test('Add plugin offers an upload and the directory, which opens on the featured plugins', async ({ page }) => {
	await page.route('https://api.wordpress.org/plugins/info/1.2/**', (route) => route.fulfill({ json: FEATURED }));
	await openAdmin(page, PAGE);

	await page.locator(ROOT).getByRole('button', { name: 'Add plugin', exact: true }).click();
	await page.getByRole('menuitem', { name: 'Upload plugin' }).click();

	const upload = page.getByRole('dialog', { name: 'Upload plugin' });

	await expect(upload).toBeVisible();
	await expectAccessible(page, 'dialog[open]');
	// The dialog is persistent, so that a file being sent is not lost to Escape: its X closes it.
	await upload.getByRole('button', { name: 'Close' }).click();
	await expect(upload).toBeHidden();

	await page.locator(ROOT).getByRole('button', { name: 'Add plugin', exact: true }).click();
	await page.getByRole('menuitem', { name: 'Search WordPress.org' }).click();

	await expect(page).toHaveURL(/view=add/);
	await expect(page.getByRole('heading', { name: 'Featured plugins' })).toBeVisible();
	await expect(page.locator('[data-fd-repo-plugin="e2e-featured"]')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Install E2E Featured' })).toBeVisible();
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
});

test('a directory search is walked page by page, and the page survives a reload', async ({ page }) => {
	await page.route('https://api.wordpress.org/plugins/info/1.2/**', (route) => {
		const asked = Number(new URL(route.request().url()).searchParams.get('request[page]'));

		return route.fulfill({
			json: {
				info: { page: asked, pages: 3, results: 30 },
				plugins: [{ ...FEATURED.plugins[0], slug: `e2e-page-${asked}`, name: `E2E Page ${asked}` }],
			},
		});
	});
	await openAdmin(page, `${PAGE}#/?view=add&search=e2e`);

	await expect(page.locator('[data-fd-repo-plugin="e2e-page-1"]')).toBeVisible();

	const pagination = page.locator(ROOT).getByRole('navigation', { name: 'Pagination' });
	await pagination.getByRole('button', { name: 'Page 2' }).click();

	await expect(page).toHaveURL(/page=2/);
	await expect(page.locator('[data-fd-repo-plugin="e2e-page-2"]')).toBeVisible();
	await expect(pagination.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');

	await page.reload();
	await expect(page.locator('[data-fd-repo-plugin="e2e-page-2"]')).toBeVisible();

	// Another search is another list.
	await page.getByRole('searchbox', { name: 'Search the plugin directory' }).fill('other');
	await expect(page).not.toHaveURL(/page=2/);
	await expect(page.locator('[data-fd-repo-plugin="e2e-page-1"]')).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
});

test('the MeuMouse.com tab lists the extensions, with what each one can do here', async ({ page }) => {
	await page.route('**/wp-json/flexify-dashboard/v1/extensions**', (route) => route.fulfill({ json: EXTENSIONS }));
	await openAdmin(page, `${PAGE}#/?view=meumouse`);

	const licensed = page.locator('[data-fd-extension="wc-bling-erp"]');

	await expect(licensed).toBeVisible();
	await expect(licensed.getByText('Sincroniza pedidos e estoque.')).toBeVisible();
	await expect(licensed.getByRole('link', { name: /Get it/ })).toHaveAttribute('href', 'https://meumouse.com/plugins/bling/');
	await expect(page.locator('[data-fd-extension="wc-flexify-checkout"]').getByRole('button', { name: 'Install Flexify Checkout para WooCommerce' })).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
});
