import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wp } from './support/wp';

/**
 * Analytics (Vue), over WooCommerce's own `wc-analytics` routes: the overview, a report opened by the
 * address WooCommerce links to, the period in the address, the table with the fixture's sale and its
 * CSV, the settings, and the legacy reports sent here. The fixture's orders are imported into
 * Analytics when created.
 */

const ROOT = '#fd-analytics-page';
const ANALYTICS = 'admin.php?page=wc-admin&path=/analytics';

test.describe('with WooCommerce', () => {
	test.skip(!wooActive(), 'WooCommerce is off in this pass');

	test.beforeAll(() => {
		wp('woo-data', 'on');
	});

	test.afterAll(() => {
		wp('woo-data', 'off');
	});

	test('the overview takes over the WooCommerce app, accessible and within the width', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, `${ANALYTICS}/overview`);
		await expect(page.getByRole('heading', { name: 'Overview', level: 1 })).toBeVisible();
		await expect(page.getByRole('list', { name: 'Performance' }).getByRole('link', { name: 'Total sales' })).toBeVisible();
		await expect(page.locator('#root')).toHaveCount(0);

		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);
		expect(errors).toEqual([]);
	});

	test("WooCommerce's revenue link opens the report, the period goes in the address and the table downloads", async ({ page }) => {
		await openAdmin(page, `${ANALYTICS}/revenue`);
		await expect(page).toHaveURL(/#\/report\/revenue/);
		await expect(page.getByRole('heading', { name: 'Revenue', level: 1 })).toBeVisible();
		await expect(page.getByRole('list', { name: 'Totals' }).getByText('Net sales')).toBeVisible();

		await page.locator(ROOT).getByRole('button', { name: /^Period/ }).click();
		await page.getByRole('dialog', { name: 'Choose a period' }).getByRole('button', { name: 'Last month', exact: true }).click();
		await expect(page).toHaveURL(/period=last_month/);

		const download = page.waitForEvent('download');

		await page.getByRole('button', { name: 'Download CSV' }).click();
		expect((await download).suggestedFilename()).toMatch(/^revenue-.*\.csv$/);
		await expectAccessible(page, ROOT);
	});

	test("the products report lists the fixture's sale", async ({ page }) => {
		await openAdmin(page, `${ANALYTICS}/products`);
		await expect(page.locator(ROOT).getByText('E2E Camiseta').filter({ visible: true }).first()).toBeVisible();
		await expectNoHorizontalScroll(page);
	});

	test('the settings and the historical import render', async ({ page }) => {
		await openAdmin(page, `${ANALYTICS}/settings`);
		await expect(page.getByRole('heading', { name: 'Historical data' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Import historical data' })).toBeVisible();
		await expectAccessible(page, ROOT);
	});

	test('the legacy reports land on Analytics', async ({ page }) => {
		await openAdmin(page, 'admin.php?page=wc-reports');
		await expect(page).toHaveURL(/path=(%2F|\/)analytics(%2F|\/)overview/);
	});
});
