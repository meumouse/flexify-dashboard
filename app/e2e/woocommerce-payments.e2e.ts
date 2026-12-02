import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wp } from './support/wp';

/**
 * Payments settings (Vue): the gateways in checkout order, switched on and moved, and a gateway's page
 * with its settings and, for direct bank transfer, the bank accounts. `woo-settings off` restores the
 * gateway options.
 */

const ROOT = '#fd-store-settings-page';
const PAYMENTS = 'admin.php?page=wc-settings&tab=checkout';

interface Payments {
	enabled: boolean;
	title: string;
	accounts: string[];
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

	test('the payment methods render in checkout order, accessible and within the width', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, PAYMENTS);
		await expect(page.getByRole('heading', { name: 'Payments', level: 1 })).toBeVisible();
		await expect(page.getByRole('list', { name: 'Take offline payments' }).getByText('Direct bank transfer', { exact: true })).toBeVisible();

		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);
		expect(errors).toEqual([]);
	});

	test('an offline method is moved down its group', async ({ page }) => {
		await openAdmin(page, PAYMENTS);

		const list = page.getByRole('list', { name: 'Take offline payments' }).getByRole('listitem');
		const first = (await list.first().locator('p').first().textContent())?.trim() ?? '';

		await page.getByRole('button', { name: `Move ${first} down` }).click();
		await expect(list.nth(1).locator('p').first()).toHaveText(first);
	});

	test("WooCommerce's link opens the gateway, which saves its settings and bank accounts", async ({ page }) => {
		await openAdmin(page, `${PAYMENTS}&section=bacs`);
		await expect(page.getByRole('heading', { name: 'Direct bank transfer' })).toBeVisible();

		await page.getByRole('switch', { name: 'Offer this payment method at checkout' }).click();
		await page.getByLabel('Title', { exact: true }).fill('E2E Transferência');
		await page.getByRole('button', { name: 'Save changes' }).click();
		await expect(page.getByText('Payment method saved')).toBeVisible();

		await page.getByRole('button', { name: 'Add account' }).click();
		await page.getByRole('group', { name: /Account \d+$/ }).last().getByLabel('Account name').fill('E2E Conta');
		await page.getByRole('button', { name: 'Save bank accounts' }).click();
		await expect(page.getByText('Bank accounts saved')).toBeVisible();
		await expectAccessible(page, ROOT);

		const stored = wp<Payments>('woo-settings', 'payments');

		expect(stored.title).toBe('E2E Transferência');
		expect(stored.accounts).toContain('E2E Conta');
	});
});
