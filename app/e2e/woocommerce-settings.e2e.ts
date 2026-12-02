import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wp } from './support/wp';

/**
 * The store settings screen (Vue), drawn from the schema WooCommerce builds for each section and
 * saved through WooCommerce's own save. The fixture adds a tab the way an extension does, with a field
 * type the panel has no control for and a save hook that reads `$_POST`.
 */

const ROOT = '#fd-store-settings-page';
const SETTINGS = 'admin.php?page=wc-settings';

interface Stored {
	text: string;
	heard: string;
	low_stock: string;
	coming_soon: string;
}

test.describe('with WooCommerce', () => {
	test.skip(!wooActive(), 'WooCommerce is off in this pass');
	test.describe.configure({ mode: 'serial' });

	test.beforeAll(() => {
		wp('woo-settings', 'on');
	});

	test.afterAll(() => {
		wp('woo-settings', 'off');
	});

	test('the general tab renders from the schema, accessible and within the width', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, SETTINGS);
		await expect(page.getByRole('heading', { name: 'General', level: 1 })).toBeVisible();
		await expect(page.locator(ROOT).getByText('Currency options')).toBeVisible();
		// WooCommerce's own form is not on the page.
		await expect(page.locator('#mainform')).toHaveCount(0);

		// The tabs run in a row across the top, each with its icon.
		const tabs = page.getByRole('navigation', { name: 'Settings tabs' });
		const shipping = tabs.getByRole('link', { name: 'Shipping' });

		await expect(shipping.locator('svg')).toHaveCount(1);
		const [general, second] = await Promise.all([tabs.getByRole('link', { name: 'General' }).boundingBox(), tabs.getByRole('link', { name: 'Products' }).boundingBox()]);

		expect(Math.abs((general?.y ?? 0) - (second?.y ?? 1))).toBeLessThan(2);

		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);
		expect(errors).toEqual([]);
	});

	test('a field follows the checkbox that controls it', async ({ page }) => {
		await openAdmin(page, `${SETTINGS}&tab=products&section=inventory`);

		const amount = page.getByLabel('Low stock threshold');

		await expect(amount).toBeVisible();
		await page.getByRole('checkbox', { name: /^Enable stock management/ }).click();
		await expect(amount).toHaveCount(0);
	});

	test('a section saves through WooCommerce and the classic screen agrees', async ({ page }) => {
		await openAdmin(page, `${SETTINGS}&tab=products&section=inventory`);
		await page.getByLabel('Low stock threshold').fill('7');
		await page.getByRole('button', { name: 'Save changes' }).click();

		await expect(page.getByText('Settings saved')).toBeVisible();
		expect(wp<Stored>('woo-settings', 'check').low_stock).toBe('7');

		await openAdmin(page, `${SETTINGS}&tab=products&section=inventory&fd_classic=1`);
		await expect(page.locator('#woocommerce_notify_low_stock_amount')).toHaveValue('7');
	});

	test("an extension's tab is drawn, its unknown field links to the classic screen, and its save hook hears the form", async ({ page }) => {
		await openAdmin(page, `${SETTINGS}&tab=e2e`);
		await expect(page.getByRole('heading', { name: 'E2E Settings', level: 1 })).toBeVisible();

		const picker = page.locator('[data-setting="flexify_e2e_picker"]');

		await expect(picker.getByText('This setting is edited on the classic screen.')).toBeVisible();
		await expect(picker.getByRole('link', { name: 'Open the classic screen' })).toHaveAttribute('href', /fd_classic=1/);

		await page.getByLabel('E2E text').fill('Olá loja');
		await page.getByRole('button', { name: 'Save changes' }).click();
		await expect(page.getByText('Settings saved')).toBeVisible();

		const stored = wp<Stored>('woo-settings', 'check');

		expect(stored.text).toBe('Olá loja');
		expect(stored.heard).toBe('Olá loja');
	});

	test('site visibility has a view of its own', async ({ page }) => {
		await openAdmin(page, `${SETTINGS}&tab=site-visibility`);

		// Whichever way the site is, the test turns it the other way (the fixture puts it back).
		const comingSoon = page.getByRole('radio', { name: /^Coming soon/ });
		const wasComingSoon = await comingSoon.isChecked();

		await page.getByRole('radio', { name: wasComingSoon ? /^Live/ : /^Coming soon/ }).check();
		await expect(page.getByRole('checkbox', { name: /^Restrict to store pages only/ })).toHaveCount(wasComingSoon ? 0 : 1);
		await page.getByRole('button', { name: 'Save changes' }).click();

		await expect(page.getByText('Settings saved')).toBeVisible();
		expect(wp<Stored>('woo-settings', 'check').coming_soon).toBe(wasComingSoon ? 'no' : 'yes');
		await expectAccessible(page, ROOT);
	});

	test('a section the panel does not draw stays on WooCommerce', async ({ page }) => {
		await openAdmin(page, `${SETTINGS}&tab=advanced&section=blueprint`);
		await expect(page.locator(ROOT)).toHaveCount(0);
	});
});

test('without WooCommerce the settings screen is not there', async ({ page }) => {
	test.skip(wooActive(), 'WooCommerce is on in this pass');

	await page.goto(`/wp-admin/${SETTINGS}`);
	await expect(page.locator(ROOT)).toHaveCount(0);
});
