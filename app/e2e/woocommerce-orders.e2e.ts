import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wp } from './support/wp';

/**
 * The orders screen (Vue): the list with its counters, tabs and filters in the address, the board,
 * an order's details with a status change and a note, and the way back to the list. The orders are
 * the fixture's (`woo-data on`, billed to "E2E Cliente"), deleted afterwards.
 *
 * Status names are WooCommerce's, in the site language (English on the test site).
 */

const ROOT = '#fd-orders-page';

interface WooData {
	woo: boolean;
	orders: { processing: number; pending: number };
	paths: { products: string; orders: string };
}

let data: WooData;

/** The list, searched down to the test customer's orders. */
async function openList(page: Page, query = 'search=e2e-cliente%40example.test'): Promise<void> {
	await openAdmin(page, `${data.paths.orders}#/?${query}`);
	await expect(page.getByRole('heading', { name: 'Orders', level: 1 })).toBeVisible();
}

const orderLink = (page: Page, id: number) => page.locator(ROOT).getByRole('link', { name: `#${id}`, exact: true });

test.describe('with WooCommerce', () => {
	test.skip(!wooActive(), 'WooCommerce is off in this pass');

	test.beforeAll(() => {
		data = wp<WooData>('woo-data', 'on');
	});

	test.afterAll(() => {
		wp('woo-data', 'off');
	});

	test('the list renders without errors, accessible and within the width', async ({ page }) => {
		const errors = collectErrors(page);

		await openList(page);
		await expect(orderLink(page, data.orders.processing)).toBeVisible();
		await expect(orderLink(page, data.orders.pending)).toBeVisible();
		await expect(page.getByRole('list', { name: 'Order counters' })).toBeVisible();

		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);
		expect(errors).toEqual([]);
	});

	test('the status tab filters the list and stays in the address', async ({ page }) => {
		await openList(page);
		await page.getByRole('tab', { name: /^Pending payment/ }).click();

		await expect(page).toHaveURL(/status=pending/);
		await expect(orderLink(page, data.orders.pending)).toBeVisible();
		await expect(orderLink(page, data.orders.processing)).toHaveCount(0);
	});

	test('the board shows a column per status and moves an order', async ({ page }) => {
		await openList(page);
		await page.getByRole('button', { name: 'Board view' }).click();
		await expect(page).toHaveURL(/view=board/);

		const processing = page.getByRole('region', { name: 'Processing' });

		await expect(processing.getByText(`#${data.orders.processing}`)).toBeVisible();
		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);

		// The card menu is the way that works everywhere: keyboard, screen reader, touch.
		await processing.getByRole('button', { name: `Move order #${data.orders.processing}` }).click();
		await page.getByRole('menuitem', { name: 'Completed' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Move' }).click();

		await expect(page.getByText(`Order #${data.orders.processing} is now Completed`)).toBeVisible();
		await expect(page.getByRole('region', { name: 'Completed' }).getByText(`#${data.orders.processing}`)).toBeVisible();
	});

	test('an order opens from the list, changes status, takes a note, and back returns to the list', async ({ page }) => {
		const errors = collectErrors(page);

		await openList(page, 'search=e2e-cliente%40example.test&status=pending');
		await orderLink(page, data.orders.pending).click();

		await expect(page).toHaveURL(new RegExp(`#/order/${data.orders.pending}`));
		await expect(page.getByRole('heading', { name: `Order #${data.orders.pending}`, level: 1 })).toBeVisible();
		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);

		await page.getByRole('button', { name: 'Change status' }).click();
		// Every status in the menu carries the dot of its color.
		await expect(page.getByRole('menuitem', { name: 'On hold' }).locator('[data-fd-part="dot"]')).toBeVisible();
		await page.getByRole('menuitem', { name: 'On hold' }).click();
		await expect(page.getByText('Order marked as On hold')).toBeVisible();

		await page.getByLabel('Note', { exact: true }).fill('E2E note from the details screen');
		await page.getByRole('button', { name: 'Add note' }).click();
		await expect(page.getByText('Note added')).toBeVisible();
		await expect(page.getByRole('list', { name: 'Order notes' }).getByText('E2E note from the details screen')).toBeVisible();

		await page.getByRole('button', { name: 'Back', exact: true }).first().click();
		await expect(page).toHaveURL(/status=pending/);
		await expect(page.getByRole('tab', { name: /^Pending payment/ })).toHaveAttribute('aria-selected', 'true');
		expect(errors).toEqual([]);
	});

	test('the quick preview opens over the list', async ({ page }) => {
		await openList(page);
		await page.getByRole('button', { name: `Quick preview of order #${data.orders.processing}` }).click();

		const preview = page.getByRole('dialog', { name: `Order #${data.orders.processing}` });

		await expect(preview.getByText('E2E Camiseta')).toBeVisible();
		await expectNoHorizontalScroll(page);
		await page.keyboard.press('Escape');
		await expect(preview).toBeHidden();
	});
});

test('without WooCommerce the orders screen is not there', async ({ page }) => {
	test.skip(wooActive(), 'WooCommerce is on in this pass');

	for (const path of ['admin.php?page=wc-orders', 'edit.php?post_type=shop_order']) {
		await page.goto(`/wp-admin/${path}`);

		await expect(page.locator(ROOT)).toHaveCount(0);
		await expect(page.locator('#fd-woocommerce-script')).toHaveCount(0);
	}
});
