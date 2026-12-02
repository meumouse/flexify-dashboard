import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wp } from './support/wp';

/**
 * What an order shows from WooCommerce's newer features (Vue): the additional fields of the block
 * checkout an extension registered, and the cost of goods with the margin. The fixture registers the
 * field, fills it on the processing order and turns cost of goods on for the run.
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
});
