import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wpSubscriptions } from './support/wp';

/**
 * The subscriptions screen (Vue), which takes over WooCommerce Subscriptions' list. It exists only
 * with WooCommerce and Subscriptions both active; without either, the address is the plugin's or
 * nobody's, and the panel leaves it alone.
 */

const ROOT = '#fd-subscriptions-page';
const PATH = 'admin.php?page=wc-orders--shop_subscription';

test.describe('with WooCommerce Subscriptions', () => {
	test.skip(!wooActive(), 'WooCommerce is off in this pass');

	test.beforeAll(() => {
		test.skip(!wpSubscriptions<{ active: boolean }>('plugin', 'on').active, 'WooCommerce Subscriptions is not installed');
	});

	test('the list takes over the plugin screen, accessible and within the width', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, PATH);
		await expect(page.getByRole('heading', { name: 'Subscriptions', level: 1 })).toBeVisible();
		await expect(page.locator('.wp-list-table')).toHaveCount(0);

		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);
		expect(errors).toEqual([]);
	});

	test('the classic screen is one link away', async ({ page }) => {
		await openAdmin(page, `${PATH}&fd_classic=1`);
		await expect(page.locator(ROOT)).toHaveCount(0);
		await expect(page.locator('.wp-list-table')).toHaveCount(1);
	});

	test('the subscription reports stay where the plugin draws them', async ({ page }) => {
		await openAdmin(page, 'admin.php?page=wc-reports&tab=subscriptions');
		await expect(page).toHaveURL(/page=wc-reports&tab=subscriptions/);
	});

	test('without the plugin the address is left alone', async ({ page }) => {
		wpSubscriptions('plugin', 'off');

		try {
			// WordPress answers an unknown admin page with an error status, so the page is not opened through openAdmin.
			await page.goto(`/wp-admin/${PATH}`);
			await expect(page.locator(ROOT)).toHaveCount(0);
		} finally {
			wpSubscriptions('plugin', 'on');
		}
	});
});

test('without WooCommerce the subscriptions screen is not there', async ({ page }) => {
	test.skip(wooActive(), 'WooCommerce is on in this pass');

	await page.goto(`/wp-admin/${PATH}`);

	await expect(page.locator(ROOT)).toHaveCount(0);
	await expect(page.locator('#fd-woocommerce-script')).toHaveCount(0);
});
