import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, openAdmin } from './support/page';
import { wooActive } from './support/wp';

/**
 * The store cards of the dashboard that come from WooCommerce's home screen: the setup task list and
 * the inbox. Each draws its content, or says there is nothing, without errors.
 */

test.describe('with WooCommerce', () => {
	test.skip(!wooActive(), 'WooCommerce is off in this pass');

	test('the store setup and inbox cards render on the store section', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, 'index.php?dashboard_category=ecommerce');

		for (const title of ['Store setup', 'Store inbox']) {
			const card = page.locator('section, article, div').filter({ has: page.getByRole('heading', { name: title, exact: true }) }).last();

			await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
			await expect(card.getByText('Could not load this card.')).toHaveCount(0);
		}

		await expectAccessible(page, '#fd-dashboard-page');
		expect(errors).toEqual([]);
	});

	test('recent orders show the product, its category, the order, the customer, the status and the total', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, 'index.php?dashboard_category=ecommerce&date_from=2000-01-01');

		const card = page.locator('#woo-recent-orders');
		const firstOrder = card.getByRole('link', { name: /^#\d+/ }).first();

		await expect(firstOrder.or(card.getByText('No orders in this period.'))).toBeVisible();
		test.skip(!(await firstOrder.isVisible()), 'The store has no orders to list.');

		// The table on a wide card; on a narrow one the same cells stack, and the category is left out.
		const table = card.getByRole('region', { name: 'Recent orders' });

		if (await table.isVisible()) {
			await expect(table.getByRole('columnheader')).toHaveText(['Products', 'Category', 'Order', 'Customer', 'Status', 'Total']);
			await expect(table.getByRole('row').nth(1).getByRole('cell').first()).not.toBeEmpty();
		}

		await expectAccessible(page, '#woo-recent-orders');
		expect(errors).toEqual([]);
	});
});
