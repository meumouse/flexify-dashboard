import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wp } from './support/wp';

/**
 * The WooCommerce pages that had stayed native (Vue): the store home, Marketing, Extensions, the
 * Point of Sale settings and local pickup; and the store navigation, with a page an extension adds
 * under the WooCommerce menu (the fixture's must-use plugin).
 */

const HOME = '#fd-store-home-page';

test.describe('with WooCommerce', () => {
	test.skip(!wooActive(), 'WooCommerce is off in this pass');
	test.describe.configure({ mode: 'serial' });

	test.beforeAll(() => {
		wp('woo-settings', 'on');
	});

	test.afterAll(() => {
		wp('woo-settings', 'off');
	});

	test('the store home takes over the WooCommerce app, accessible and within the width', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, 'admin.php?page=wc-admin');
		await expect(page.getByRole('heading', { name: 'Store home', level: 1 })).toBeVisible();
		await expect(page.getByRole('list', { name: 'Needs attention' }).getByText('Orders to fulfil')).toBeVisible();
		await expect(page.locator('#root')).toHaveCount(0);

		await expectNoHorizontalScroll(page);
		await expectAccessible(page, HOME);
		expect(errors).toEqual([]);
	});

	test('marketing shows its channels', async ({ page }) => {
		await openAdmin(page, 'admin.php?page=wc-admin&path=/marketing');
		await expect(page.getByRole('heading', { name: 'Marketing', level: 1 })).toBeVisible();
		await expect(page.locator(HOME).getByRole('heading', { name: 'Channels' })).toBeVisible();
		await expectAccessible(page, HOME);
	});

	test('the old extensions page lands on the catalog', async ({ page }) => {
		await openAdmin(page, 'admin.php?page=wc-addons');
		await expect(page).toHaveURL(/path=(%2F|\/)extensions/);
		await expect(page.getByRole('heading', { name: 'Extensions', level: 1 })).toBeVisible();
		await expect(page.getByRole('list', { name: 'Extensions' }).getByRole('listitem').first()).toBeVisible({ timeout: 20_000 });
		await expectNoHorizontalScroll(page);
	});

	test('Point of Sale settings come from the schema', async ({ page }) => {
		await openAdmin(page, 'admin.php?page=wc-settings&tab=point-of-sale');
		await expect(page.locator('#fd-store-settings-page').getByRole('heading', { name: 'Store details' })).toBeVisible();
	});

	test('local pickup saves a location', async ({ page }) => {
		// The store settings are the heaviest answer of the admin (the whole settings schema), and on a
		// local server that recycles its PHP workers one load took most of the default 45 seconds.
		test.setTimeout(90_000);

		await test.step('open the pickup locations', async () => {
			await openAdmin(page, 'admin.php?page=wc-settings&tab=shipping&section=pickup_location');
			await page.getByRole('button', { name: 'Add location' }).click();
		});

		await test.step('name and save a location', async () => {
			await page.getByRole('list', { name: 'Pickup locations' }).getByRole('group').last().getByLabel('Location name').fill('E2E Loja');
			await page.getByRole('button', { name: 'Save changes' }).click();
			await expect(page.getByText('Local pickup saved')).toBeVisible({ timeout: 30_000 });
		});

		expect(wp<{ locations: string[] }>('woo-settings', 'pickup').locations).toContain('E2E Loja');
		await expectAccessible(page, '#fd-store-settings-page');
	});

	test("the store navigation lists an extension's page, which opens with it", async ({ page }) => {
		await openAdmin(page, 'admin.php?page=wc-settings');

		// Pills on a wide screen, a select on a narrow one.
		const pills = page.getByRole('navigation', { name: 'Store pages' }).filter({ visible: true });
		const select = page.getByRole('combobox', { name: 'Store pages' }).filter({ visible: true });

		if (await pills.count()) {
			await expect(pills.getByRole('link', { name: 'E2E Extensão' })).toBeVisible();
		} else {
			await select.click();
			await expect(page.getByRole('option', { name: 'E2E Extensão' })).toBeVisible();
			await page.keyboard.press('Escape');
		}

		await openAdmin(page, 'admin.php?page=e2e-extension');
		await expect(page.getByRole('heading', { name: 'E2E extension page' })).toBeVisible();
		await expect(page.locator('#fd-store-nav [data-fd-store-nav]')).toBeVisible();
		await expectNoHorizontalScroll(page);
		await expectAccessible(page, '#fd-store-nav');
	});
});
