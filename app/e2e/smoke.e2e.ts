import { expect, test } from '@playwright/test';
import { wooActive } from './support/wp';
import { collectErrors, openAdmin } from './support/page';

/**
 * The admin opens, signed in as the test administrator, at every width and with or without
 * WooCommerce. Everything else in the suite stands on this.
 */

test('the admin opens with the panel shell', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page);

	await expect(page.locator('#flexify-dashboard-app-wrapper')).toBeAttached();
	expect(errors).toEqual([]);
});

test('the admin menu reflects whether WooCommerce is active', async ({ page }) => {
	await openAdmin(page);

	const menu = await page.locator('#fd-admin-menu').textContent();

	expect(menu, 'the menu data the PHP prints').toBeTruthy();
	expect(menu!.includes('woocommerce'), 'WooCommerce in the menu').toBe(wooActive());
});
