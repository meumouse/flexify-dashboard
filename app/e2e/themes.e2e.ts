import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wpSite } from './support/wp';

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
/** A default theme that is not the active one; Local ships three. */
const another = () => (original === 'twentytwentyfour' ? 'twentytwentythree' : 'twentytwentyfour');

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
	const auto = details.getByRole('switch', { name: 'Update automatically' });

	await expect(auto).toHaveAttribute('aria-checked', 'false');
	await auto.click();
	await expect(page.getByText('Automatic updates changed')).toBeVisible();
	await expect(auto).toHaveAttribute('aria-checked', 'true');

	await auto.click();
	await expect(auto).toHaveAttribute('aria-checked', 'false');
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
