import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wpSite } from './support/wp';

/**
 * Appearance → Themes: the installed themes, activating one, automatic updates, and the search of
 * WordPress.org (answered by a stub: the specs install nothing).
 *
 * The site's theme is read before the specs and put back after them. The theme they activate, update
 * and pretend to delete is one of their own (`theme on`), installed beside the site's and removed after.
 */

const ROOT = '#fd-themes-page';

let original = '';
let spare = '';

test.beforeAll(() => {
	// First, so that a run that died with the spare theme active is put back before the site's is read.
	spare = wpSite<{ theme: string }>('theme', 'on').theme;
	original = String(wpSite<{ value: string }>('option', 'stylesheet').value);
});

test.afterAll(() => {
	wpSite('switch-theme', original);
	wpSite('theme', 'off');
});

const root = (page: Page) => page.locator(ROOT);
const card = (page: Page, stylesheet: string) => root(page).locator(`[data-theme="${stylesheet}"]`);
/** The theme that is not the site's: the specs' own. */
const another = () => spare;

test('the installed themes render, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'themes.php');
	await expect(page.getByRole('heading', { name: 'Themes', level: 1 })).toBeVisible();
	await expect(card(page, original)).toContainText('Active');
	await expect(card(page, another()).getByRole('button', { name: 'Activate' })).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('a theme is activated after a confirmation', async ({ page }) => {
	// From the site's theme, so that a retry after an attempt that did activate starts the same way.
	wpSite('switch-theme', original);
	await openAdmin(page, 'themes.php');

	await card(page, another()).getByRole('button', { name: 'Activate' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Activate' }).click();
	await expect(page.getByText('Theme activated')).toBeVisible();

	await expect(card(page, another())).toContainText('Active');
	expect(wpSite<{ value: string }>('option', 'stylesheet').value).toBe(another());
});

test('automatic updates are switched from the details of a theme', async ({ page }) => {
	await openAdmin(page, 'themes.php');

	await card(page, another()).getByRole('button', { name: /^Details of/ }).click();

	const details = page.getByTestId('theme-details');

	// A side panel (a bottom sheet on a phone), as the details of a plugin are.
	await expect(page.locator('dialog[data-fd-component="drawer"]').filter({ has: details })).toBeVisible();
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, 'dialog[data-fd-component="drawer"][open]');

	const auto = details.getByRole('switch', { name: 'Update automatically' });

	await expect(auto).toHaveAttribute('aria-checked', 'false');
	await auto.click();
	await expect(page.getByText('Automatic updates changed')).toBeVisible();
	await expect(auto).toHaveAttribute('aria-checked', 'true');

	await auto.click();
	await expect(auto).toHaveAttribute('aria-checked', 'false');
});

test('a theme being deleted says so on its card, which a failed delete gives back', async ({ page }) => {
	// The spare theme, inactive again: only a theme that is not in use can be deleted.
	wpSite('switch-theme', original);

	let answer = () => {};
	const held = new Promise<void>((resolve) => (answer = resolve));

	// Nothing is deleted from the site: the request waits, then fails. Matched on the route whatever
	// form the REST address takes (`/wp-json/…`, or `?rest_route=…` on a site without pretty links),
	// so a delete can never get through to the server.
	await page.route(
		(url) => `${url.pathname}${decodeURIComponent(url.search)}`.includes('flexify-dashboard/v1/themes/'),
		async (route) => {
			if (route.request().method() === 'GET') {
				return route.fallback();
			}

			await held;
			await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 'fd_e2e', message: 'The delete was refused.' }) });
		},
	);

	await openAdmin(page, 'themes.php');

	const inactive = card(page, another());

	await inactive.getByRole('button', { name: /^Actions for/ }).click();
	await page.getByRole('menuitem', { name: 'Delete' }).click();
	await expect(page.getByRole('dialog').filter({ hasText: 'Delete this theme?' })).toBeVisible();
	await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();

	await expect(inactive).toHaveAttribute('aria-busy', 'true');
	await expect(inactive.getByRole('status')).toContainText('Deleting');
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);

	answer();
	await expect(page.getByText('The delete was refused.')).toBeVisible();
	await expect(inactive).not.toHaveAttribute('aria-busy', 'true');
	await expect(inactive.getByRole('button', { name: 'Activate' })).toBeVisible();
});

test('Add theme offers an upload and the search of WordPress.org', async ({ page }) => {
	await page.route('**/flexify-dashboard/v1/themes/repository*', (route) =>
		route.fulfill({ status: 200, contentType: 'application/json', headers: { 'X-WP-Total': '0', 'X-WP-TotalPages': '0' }, body: '[]' }),
	);
	await openAdmin(page, 'themes.php');

	await root(page).getByRole('button', { name: 'Add theme', exact: true }).click();
	await page.getByRole('menuitem', { name: 'Upload theme' }).click();

	const upload = page.getByRole('dialog', { name: 'Upload theme' });

	await expect(upload).toBeVisible();
	await expectAccessible(page, 'dialog[open]');
	await upload.getByRole('button', { name: 'Close' }).click();
	await expect(upload).toBeHidden();

	await root(page).getByRole('button', { name: 'Add theme', exact: true }).click();
	await page.getByRole('menuitem', { name: 'Search WordPress.org' }).click();

	await expect(page).toHaveURL(/themes\.php#\/add/);
	await expect(page.getByRole('searchbox', { name: 'Search themes on WordPress.org' })).toBeVisible();
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
});

test("WordPress's own Add theme link opens the search of WordPress.org", async ({ page }) => {
	await page.route('**/flexify-dashboard/v1/themes/repository*', (route) =>
		route.fulfill({
			status: 200,
			contentType: 'application/json',
			headers: { 'X-WP-Total': '1', 'X-WP-TotalPages': '1' },
			body: JSON.stringify([{ slug: 'fd-e2e-theme', name: 'E2E Theme', version: '1.0', author: 'E2E', description: 'A theme for the specs.', screenshot: '', rating: 90, installs: 10, preview_url: '', installed: false }]),
		}),
	);

	await openAdmin(page, 'theme-install.php');
	await expect(page).toHaveURL(/themes\.php#\/add/);

	const found = page.getByTestId('repository-themes');

	await expect(found).toContainText('E2E Theme');
	await expect(found.getByRole('button', { name: 'Install' })).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
});

test('the native themes screen stays one argument away', async ({ page }) => {
	await openAdmin(page, 'themes.php?fd_classic=1');

	await expect(page.locator(ROOT)).toHaveCount(0);
	await expect(page.locator('.theme-browser')).toBeAttached();
});
