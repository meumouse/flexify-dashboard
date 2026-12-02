import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wp } from './support/wp';

/**
 * The customers screen (Vue), which takes over a page WooCommerce draws with its own React app
 * (`wc-admin&path=/customers`): the panel mounts, WooCommerce's app does not, and the fixture's guest
 * buyer is listed with what they spent.
 */

const ROOT = '#fd-customers-page';
const PATH = 'admin.php?page=wc-admin&path=/customers';

interface WooData {
	customer: string;
	orders: { processing: number; pending: number };
}

let data: WooData;

test.describe('with WooCommerce', () => {
	test.skip(!wooActive(), 'WooCommerce is off in this pass');

	test.beforeAll(() => {
		data = wp<WooData>('woo-data', 'on');
	});

	test.afterAll(() => {
		wp('woo-data', 'off');
	});

	test('the list takes over the WooCommerce app, accessible and within the width', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, PATH);
		await expect(page.getByRole('heading', { name: 'Customers', level: 1 })).toBeVisible();
		// WooCommerce's app mounts on #root; it must not be on the page at all.
		await expect(page.locator('#root')).toHaveCount(0);

		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);
		expect(errors).toEqual([]);
	});

	test('a search finds the guest buyer and keeps the filter in the address', async ({ page }) => {
		await openAdmin(page, PATH);
		await page.getByRole('searchbox', { name: 'Search customers' }).fill('e2e-cliente');

		await expect(page).toHaveURL(/search=e2e-cliente/);
		const row = page.locator(ROOT).getByRole('link', { name: 'E2E Cliente' });

		await expect(row).toBeVisible();
		// A guest opens by the report's own id (registered customers by user id).
		await expect(row).toHaveAttribute('href', /#\/guest\/\d+$/);

		await page.getByRole('tab', { name: 'Registered' }).click();
		await expect(page).toHaveURL(/type=registered/);
		await expect(page.locator(ROOT).getByRole('link', { name: 'E2E Cliente' })).toHaveCount(0);
	});

	test('a guest opens with what they bought', async ({ page }) => {
		await openAdmin(page, `${PATH}#/?search=e2e-cliente`);
		await page.locator(ROOT).getByRole('link', { name: 'E2E Cliente' }).click();

		await expect(page).toHaveURL(/#\/guest\/\d+$/);
		await expect(page.getByRole('heading', { name: 'E2E Cliente', level: 1 })).toBeVisible();
		await expect(page.getByRole('list', { name: 'Latest orders' }).getByRole('link', { name: `#${data.orders.processing}` })).toBeVisible();
		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);
	});

	test('a customer is created and edited', async ({ page }) => {
		await openAdmin(page, `${PATH}#/new`);
		await page.getByRole('textbox', { name: /^E-mail/ }).first().fill('e2e-novo@example.test');
		await page.getByLabel('First name').first().fill('E2E');
		await page.getByLabel('Last name').first().fill('Novo');
		await page.getByRole('button', { name: 'Create customer' }).click();

		await expect(page.getByText('Customer created')).toBeVisible();
		await expect(page).toHaveURL(/#\/user\/\d+$/);

		await page.getByLabel('Last name').first().fill('Novíssimo');
		await page.getByRole('button', { name: 'Save changes' }).click();
		await expect(page.getByText('Customer saved')).toBeVisible();
		await expectAccessible(page, ROOT);
	});

	test('the classic screen is one link away', async ({ page }) => {
		await openAdmin(page, `${PATH}&fd_classic=1`);
		await expect(page.locator(ROOT)).toHaveCount(0);
		await expect(page.locator('#root')).toHaveCount(1);
	});
});

test('without WooCommerce the customers screen is not there', async ({ page }) => {
	test.skip(wooActive(), 'WooCommerce is on in this pass');

	// WordPress answers an unknown admin page with an error status, so the page is not opened through openAdmin.
	await page.goto(`/wp-admin/${PATH}`);

	await expect(page.locator(ROOT)).toHaveCount(0);
	await expect(page.locator('#fd-woocommerce-script')).toHaveCount(0);
});
