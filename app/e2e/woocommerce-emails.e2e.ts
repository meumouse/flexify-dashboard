import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wp } from './support/wp';

/**
 * E-mail settings (Vue): the notifications by who gets them, the sender and template options from
 * the schema, and one e-mail's settings, preview and test. `woo-settings off` restores the "new
 * order" e-mail.
 */

const ROOT = '#fd-store-settings-page';
const EMAILS = 'admin.php?page=wc-settings&tab=email';

test.describe('with WooCommerce', () => {
	test.skip(!wooActive(), 'WooCommerce is off in this pass');
	test.describe.configure({ mode: 'serial' });

	test.beforeAll(() => {
		wp('woo-settings', 'on');
	});

	test.afterAll(() => {
		wp('woo-settings', 'off');
	});

	test('the e-mails and the sender options render, accessible and within the width', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, EMAILS);
		await expect(page.getByRole('heading', { name: 'Emails', level: 1 })).toBeVisible();
		await expect(page.getByRole('list', { name: 'Sent to the store' }).getByText('New order', { exact: true })).toBeVisible();
		await expect(page.getByLabel('"From" name')).toBeVisible();

		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);
		expect(errors).toEqual([]);
	});

	test("WooCommerce's link opens an e-mail, which saves and shows its preview", async ({ page }) => {
		await openAdmin(page, `${EMAILS}&section=wc_email_new_order`);
		await expect(page.getByRole('heading', { name: 'New order', level: 2 })).toBeVisible();

		await page.getByLabel('Subject', { exact: true }).fill('E2E pedido {order_number}');
		await page.getByRole('button', { name: 'Save changes' }).click();
		await expect(page.getByText('E-mail saved')).toBeVisible();
		expect(wp<{ subject: string }>('woo-settings', 'emails').subject).toBe('E2E pedido {order_number}');

		await expect(page.locator('iframe[title="E-mail preview"]')).toHaveAttribute('src', /preview_woocommerce_mail=true.*type=WC_Email_New_Order/);
		await expectAccessible(page, ROOT);

		// Through WooCommerce's own preview route, with the nonce it checks.
		await page.getByLabel('Send a test to').fill('e2e@example.test');
		await page.getByRole('button', { name: 'Send test' }).click();
		await expect(page.getByText('Test e-mail sent')).toBeVisible();
	});
});
