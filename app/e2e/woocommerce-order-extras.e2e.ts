import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wp } from './support/wp';

/**
 * What an order shows from WooCommerce's newer features (Vue): the additional fields of the block
 * checkout an extension registered, the cost of goods with the margin, the customer history and the
 * order attribution, and an extension's order panel. The fixture registers the field and the panel,
 * fills the processing order and turns cost of goods on for the run.
 */

const ROOT = '#fd-orders-page';

interface WooData {
	products: { simple: number };
	orders: { processing: number };
	paths: { orders: string };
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
