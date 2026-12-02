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
});
