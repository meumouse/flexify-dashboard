import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wp } from './support/wp';

/**
 * What an order shows from WooCommerce's newer features (Vue): the additional fields of the block
 * checkout an extension registered, the cost of goods with the margin, the customer history and the
 * order attribution, and an extension's order panel; and, in the lists, what an extension adds with
 * the hooks of the native ones: columns in orders, products and users, and a bulk action in orders.
 * The fixture registers the field, the panel, the columns and the action, fills the processing
 * order and turns cost of goods on for the run.
 */

const ROOT = '#fd-orders-page';

interface WooData {
	products: { simple: number };
	orders: { processing: number };
	paths: { orders: string; products: string };
}

let data: WooData;

test.describe('with WooCommerce', () => {
	test.skip(!wooActive(), 'WooCommerce is off in this pass');

	test.beforeAll(() => {
		data = wp<WooData>('woo-data', 'on');
		wp('order-extras', 'on', String(data.orders.processing), String(data.products.simple));
	});

	test.afterAll(() => {
		wp('order-extras', 'off');
		wp('woo-data', 'off');
	});

	test('the order shows its checkout fields, cost of goods and margin', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, `${data.paths.orders}#/order/${data.orders.processing}`);

		await expect(page.getByRole('heading', { name: 'Checkout fields' })).toBeVisible();
		await expect(page.locator(ROOT).getByText('E2E Gift message')).toBeVisible();
		await expect(page.locator(ROOT).getByText('Feliz aniversário')).toBeVisible();

		await expect(page.getByText('Cost of goods', { exact: true })).toBeVisible();
		await expect(page.locator(ROOT).locator('dt', { hasText: 'Margin' }).locator('xpath=following-sibling::dd')).toHaveText(/79[.,]80/);

		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);
		expect(errors).toEqual([]);
	});

	test('the order shows the customer history and the attribution behind "Show details"', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, `${data.paths.orders}#/order/${data.orders.processing}`);

		const history = page.locator('[data-order-card="customer-history"]');
		const attribution = page.locator('[data-order-card="attribution"]');

		await expect(history.getByText('Total orders')).toBeVisible();
		await expect(history.getByText('Average order value')).toBeVisible();
		await expect(attribution.getByText('Mobile')).toBeVisible();
		await expect(attribution.locator('dt', { hasText: 'Session page views' }).locator('xpath=following-sibling::dd')).toHaveText('4');

		await expect(attribution.getByText('e2e-campaign')).toBeHidden();
		await attribution.getByText('Show details').click();
		await expect(attribution.getByText('e2e-campaign')).toBeVisible();
		await expect(attribution.locator('dt', { hasText: 'Medium' }).locator('xpath=following-sibling::dd')).toHaveText('cpc');

		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);
		expect(errors).toEqual([]);
	});

	test("the list shows the column an extension added to WooCommerce's orders list", async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, data.paths.orders);

		// The table and the phone's cards are both in the page; only one of them shows.
		const cells = page.locator(`${ROOT} [data-extension-column="e2e_erp"]:visible`);

		await expect(page.locator(ROOT).getByText('E2E ERP').locator('visible=true').first()).toBeVisible();
		await expect(cells.first()).toHaveText(/^ERP \d+$/);
		await expect(cells.first().locator('span')).toHaveCSS('background-color', 'rgb(10, 107, 42)');

		// What the extension printed besides formatting did not come along.
		await expect(page.locator(`${ROOT} [data-extension-column="e2e_erp"] button`)).toHaveCount(0);
		await cells.first().click();
		expect(await page.evaluate(() => (window as unknown as { e2eLeak?: number }).e2eLeak)).toBeUndefined();

		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);

		// The column is one of those the list lets the user hide, and the choice outlives the visit.
		await page.locator(ROOT).getByRole('button', { name: 'Visible columns' }).click();
		await page.getByRole('menuitem', { name: 'E2E ERP' }).click();
		await expect(cells).toHaveCount(0);

		await page.reload();
		await expect(page.locator(`${ROOT} [data-extension-column]:visible`).first()).toBeVisible();
		await expect(cells).toHaveCount(0);

		expect(errors).toEqual([]);
	});

	test("the list runs the bulk action an extension added to WooCommerce's orders list", async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, data.paths.orders);

		// The fixture's column counts the runs on each order, so the action is seen by its effect.
		const runs = page.locator(`${ROOT} [data-extension-column="e2e_runs"]:visible`).first();

		await expect(runs).toHaveText(/^Runs \d+$/);

		const before = Number((await runs.textContent())?.replace(/\D/g, ''));

		await page.locator(ROOT).getByRole('checkbox', { name: /^Select order #/ }).locator('visible=true').first().check();
		await page.locator(ROOT).getByRole('button', { name: 'More actions' }).click();
		await page.getByRole('menuitem', { name: 'E2E Send to ERP' }).click();

		await expect(page.locator('[data-fd-component="toast"]').filter({ hasText: 'Applied to 1 item' })).toBeVisible();
		await expect(runs).toHaveText(`Runs ${before + 1}`);

		await expectNoHorizontalScroll(page);
		expect(errors).toEqual([]);
	});

	test('the products and the users lists show the columns extensions added to the native ones', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, data.paths.products);
		await expect(page.locator('[data-extension-column="e2e_stockist"]:visible').first()).toHaveText(/^Stockist \d+$/);
		await expectNoHorizontalScroll(page);

		await openAdmin(page, 'users.php');
		await expect(page.locator('[data-extension-column="e2e_tier"]:visible').first()).toHaveText(/^Tier \d+$/);
		await expectNoHorizontalScroll(page);

		expect(errors).toEqual([]);
	});

	test("an extension's panel draws its data and its buttons call the extension's route", async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, `${data.paths.orders}#/order/${data.orders.processing}`);

		const panel = page.locator('[data-order-panel="e2e-gateway"]');

		await expect(panel.getByRole('heading', { name: 'E2E Gateway' })).toBeVisible();
		await expect(panel.getByText('Authorized')).toBeVisible();
		await expect(panel.getByText('e2e-pay-123')).toBeVisible();
		await expect(panel.getByText('BR123456789')).toBeVisible();
		// A row without a value and an action that leads nowhere are left out.
		await expect(panel.getByText('Empty', { exact: true })).toHaveCount(0);
		await expect(panel.getByRole('button', { name: /Dropped/ })).toHaveCount(0);

		await panel.getByRole('button', { name: 'Capture payment' }).click();
		const dialog = page.getByRole('dialog', { name: 'Capture payment' });

		await expect(dialog.getByText('Capture at E2E Gateway?')).toBeVisible();
		await dialog.getByLabel('Amount').fill('12.5');
		await expectAccessible(page, 'dialog[open]');
		await dialog.getByRole('button', { name: 'Capture payment' }).click();
		await expect(page.getByText('E2E received 12.5')).toBeVisible();

		await panel.getByRole('button', { name: 'Add tracking code' }).click();
		await panel.getByLabel('Tracking code').fill('BR999');
		await panel.getByRole('button', { name: 'Save tracking' }).click();
		await expect(page.getByText('E2E received BR999')).toBeVisible();
		await expect(panel.getByRole('button', { name: 'Add tracking code' })).toBeVisible();

		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);
		expect(errors).toEqual([]);
	});
});
