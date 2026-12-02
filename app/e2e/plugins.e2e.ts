import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wp } from './support/wp';

/**
 * The plugins screen: the installed list drawn from the page, the views in the address, and a plugin
 * switched on and off. Only the sample plugin the fixture writes is switched — never WooCommerce or
 * this plugin, which the rest of the suite runs on.
 */

const ROOT = '#fd-plugins-page';
const PAGE = 'admin.php?page=plugin-manager';

let sample = '';

test.beforeAll(() => {
	sample = wp<{ plugin: string }>('admin', 'on').plugin;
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

test('a plugin is activated and deactivated', async ({ page }) => {
	await openAdmin(page, PAGE);

	const row = page.locator(`[data-fd-plugin="${sample}"]`);

	await row.getByRole('button', { name: 'Activate' }).click();
	await expect(page.getByText('Plugin activated')).toBeVisible();
	await expect(row.getByText('Active', { exact: true })).toBeVisible();

	await row.getByRole('button', { name: 'Deactivate' }).click();
	await expect(page.getByText('Plugin deactivated')).toBeVisible();
	await expect(row.getByRole('button', { name: 'Activate' })).toBeVisible();
});

test('the view travels in the address', async ({ page }) => {
	await openAdmin(page, PAGE);
	await page.getByRole('tab', { name: /^Inactive/ }).click();

	await expect(page).toHaveURL(/view=inactive/);
	await expect(page.locator(`[data-fd-plugin="${sample}"]`)).toBeVisible();
	// Only switched-off plugins: no row in this view carries the "Active" badge.
	await expect(page.locator('[data-fd-plugin]').getByText('Active', { exact: true })).toHaveCount(0);

	await page.getByRole('tab', { name: 'Add new' }).click();
	await expect(page.getByRole('searchbox', { name: 'Search the plugin directory' })).toBeVisible();
	await expectNoHorizontalScroll(page);
});
