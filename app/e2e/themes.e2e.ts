import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { pluginRoot, wpSite } from './support/wp';

/**
 * Appearance → Themes: the installed themes, activating one, automatic updates, and the search of
 * WordPress.org (answered by a stub: the specs install nothing).
 *
 * The site's theme is read before the specs and put back after them.
 */

const ROOT = '#fd-themes-page';

let original = '';

test.beforeAll(() => {
	original = String(wpSite<{ value: string }>('option', 'stylesheet').value);
});

test.afterAll(() => {
	wpSite('switch-theme', original);
});

const root = (page: Page) => page.locator(ROOT);
const card = (page: Page, stylesheet: string) => root(page).locator(`[data-theme="${stylesheet}"]`);
/**
 * A default theme that is not the active one. Local ships three, but a site that has been worked on
 * may have lost one, so it is whichever of them is still in the themes folder.
 */
const another = () => {
	const found = ['twentytwentyfour', 'twentytwentythree', 'twentytwentyfive'].find((theme) => theme !== original && existsSync(resolve(pluginRoot, '../../themes', theme)));

	if (!found) {
		throw new Error('The themes specs need a second default theme installed (Twenty Twenty-Three, -Four or -Five).');
	}

	return found;
};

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
	let answer = () => {};
	const held = new Promise<void>((resolve) => (answer = resolve));

	// Nothing is deleted from the site: the request waits, then fails.
	await page.route('**/flexify-dashboard/v1/themes/*', async (route) => {
		if (route.request().method() === 'GET') {
			return route.fallback();
		}

		await held;
		await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 'fd_e2e', message: 'The delete was refused.' }) });
	});

	await openAdmin(page, 'themes.php');

	const inactive = root(page).locator('[data-theme]').filter({ has: page.getByRole('button', { name: 'Activate' }) }).first();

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
