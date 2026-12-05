import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wp } from './support/wp';

/**
 * The products screen (Vue): the catalog with its counters, tabs and filters in the address, quick
 * edit, a variable product's variations and the product editor. Every test works on products the
 * fixture creates (`woo-data on`, all named `E2E …`) and deletes afterwards.
 */

const ROOT = '#fd-products-page';

interface WooData {
	woo: boolean;
	products: { simple: number; draft: number; variable: number };
	paths: { products: string; orders: string };
}

let data: WooData;

/** The list, searched down to the test products so the store's own catalog does not get in the way. */
async function openList(page: Page, query = 'search=E2E'): Promise<void> {
	await openAdmin(page, `${data.paths.products}#/?${query}`);
	await expect(page.getByRole('heading', { name: 'Products', level: 1 })).toBeVisible();
}

test.describe('with WooCommerce', () => {
	test.skip(!wooActive(), 'WooCommerce is off in this pass');

	test.beforeAll(() => {
		data = wp<WooData>('woo-data', 'on');
	});

	test.afterAll(() => {
		wp('woo-data', 'off');
	});

	test('the catalog renders without errors, accessible and within the width', async ({ page }) => {
		const errors = collectErrors(page);

		await openList(page);
		await expect(page.locator(ROOT).getByText('E2E Camiseta', { exact: true }).filter({ visible: true }).first()).toBeVisible();
		await expect(page.getByRole('list', { name: 'Catalog counters' })).toBeVisible();

		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);
		expect(errors).toEqual([]);
	});

	test('the status tab filters the list and stays in the address', async ({ page }) => {
		await openList(page);
		await page.getByRole('tab', { name: /^Drafts/ }).click();

		await expect(page).toHaveURL(/status=draft/);
		await expect(page.locator(ROOT).getByText('E2E Rascunho', { exact: true }).filter({ visible: true }).first()).toBeVisible();
		await expect(page.locator(ROOT).getByText('E2E Camiseta')).toHaveCount(0);

		// The filters survive a reload: they live in the address.
		await page.reload();
		await expect(page.getByRole('tab', { name: /^Drafts/ })).toHaveAttribute('aria-selected', 'true');
		await expectNoHorizontalScroll(page);
	});

	test('quick edit saves a price', async ({ page }) => {
		await openList(page, 'search=E2E%20Camiseta');
		await page.getByRole('button', { name: 'Actions for E2E Camiseta' }).click();
		await page.getByRole('menuitem', { name: 'Quick edit' }).click();

		const panel = page.getByRole('dialog', { name: 'Quick edit' });

		await expect(panel).toBeVisible();
		await panel.getByLabel(/^Regular price/).fill('64');
		await panel.getByRole('button', { name: 'Save changes' }).click();

		await expect(page.getByText('Product updated')).toBeVisible();
		await expect(panel).toBeHidden();
		await expect(page.locator(ROOT).getByText(/64/).filter({ visible: true }).first()).toBeVisible();
	});

	test('the variations of a variable product are listed from the catalog', async ({ page }) => {
		await openList(page, 'search=E2E%20T%C3%AAnis');
		await page.getByRole('button', { name: 'Actions for E2E Tênis' }).click();
		await page.getByRole('menuitem', { name: 'Variations' }).click();

		const panel = page.getByRole('dialog', { name: 'Variations of E2E Tênis' });

		await expect(panel.getByText('Tamanho: P')).toBeVisible();
		await expect(panel.getByText('Tamanho: M')).toBeVisible();
		await expectNoHorizontalScroll(page);
		await expectAccessible(page, '[data-fd-component="drawer"][open]');
	});

	test('the editor opens a product from the address and saves it', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, `${data.paths.products}#/product/${data.products.simple}`);

		const name = page.getByRole('textbox', { name: 'Product name', exact: true });

		await expect(name).toHaveValue('E2E Camiseta');
		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);

		await name.fill('E2E Camiseta editada');
		await page.getByRole('button', { name: 'Update' }).click();
		await expect(page.getByText(/^Product saved/)).toBeVisible();

		await page.reload();
		await expect(page.getByRole('textbox', { name: 'Product name', exact: true })).toHaveValue('E2E Camiseta editada');

		// Put the name back: the tests after this one look the product up by it.
		await page.getByRole('textbox', { name: 'Product name', exact: true }).fill('E2E Camiseta');
		await page.getByRole('button', { name: 'Update' }).click();
		await expect(page.getByText(/^Product saved/).first()).toBeVisible();
		expect(errors).toEqual([]);
	});

	test('the editor lists the variations of a variable product', async ({ page }) => {
		await openAdmin(page, `${data.paths.products}#/product/${data.products.variable}`);

		const variations = page.getByRole('list', { name: 'Variations' });

		await expect(variations.getByRole('listitem')).toHaveCount(2);
		await expect(page.getByRole('button', { name: 'Generate variations' })).toBeEnabled();
		await expectNoHorizontalScroll(page);
	});

	test('the editor draws the product data tab an extension describes, and saves only what changed', async ({ page }) => {
		const product = String(data.products.simple);

		wp('product-panel', 'on');

		try {
			const errors = collectErrors(page);

			await openAdmin(page, `${data.paths.products}#/product/${product}`);

			const panel = page.locator('[data-product-panel="e2e_panel"]');

			await expect(panel.getByRole('heading', { name: 'E2E Panel', level: 3 })).toBeVisible();
			await expect(panel.getByText('E2E panel notice.')).toBeVisible();
			await expect(panel.getByRole('heading', { name: 'E2E group', level: 4 })).toBeVisible();
			await expect(panel.getByRole('textbox', { name: 'E2E locked' })).toBeDisabled();

			// The tab the extension does not describe is still only on the classic screen, and says so.
			await expect(page.getByText(/E2E Legacy/)).toBeVisible();
			await expect(page.getByText(/E2E Panel,|, E2E Panel/)).toHaveCount(0);

			// A field that depends on a checkbox shows once the box is ticked.
			await expect(panel.getByRole('spinbutton', { name: 'E2E amount' })).toHaveCount(0);
			await panel.getByRole('checkbox', { name: 'E2E enabled' }).check();
			await panel.getByRole('spinbutton', { name: 'E2E amount' }).fill('12.5');

			await expectNoHorizontalScroll(page);
			await expectAccessible(page, ROOT);

			await page.getByRole('button', { name: 'Update' }).click();
			await expect(page.getByText(/^Product saved/)).toBeVisible();

			// The select nobody touched and the disabled field are not written.
			expect(wp('product-panel', 'check', product)).toEqual({ enabled: 'yes', amount: '12.5', mode: '', locked: '' });

			await page.reload();
			await expect(page.locator('[data-product-panel="e2e_panel"]').getByRole('spinbutton', { name: 'E2E amount' })).toHaveValue('12.5');
			expect(errors).toEqual([]);
		} finally {
			wp('product-panel', 'off', product);
		}
	});

	test('back from a catalog view returns to the list with its filters', async ({ page }) => {
		await openList(page, 'search=E2E&status=publish');
		await page.locator(ROOT).getByRole('button', { name: 'More' }).click();
		await page.getByRole('menuitem', { name: 'Categories' }).click();

		await expect(page.getByRole('heading', { name: 'Product categories' })).toBeVisible();
		await expectNoHorizontalScroll(page);
		// The view is a screen at its own address, with no back button of its own: the way back is the browser's.
		await page.goBack();

		await expect(page).toHaveURL(/status=publish/);
		await expect(page.getByRole('tab', { name: /^Published/ })).toHaveAttribute('aria-selected', 'true');
		await expect(page.locator(ROOT).getByText('E2E Camiseta', { exact: true }).filter({ visible: true }).first()).toBeVisible();
	});
});

test('without WooCommerce the products screen is not there', async ({ page }) => {
	test.skip(wooActive(), 'WooCommerce is on in this pass');

	await page.goto('/wp-admin/edit.php?post_type=product');

	await expect(page.locator(ROOT)).toHaveCount(0);
	await expect(page.locator('#fd-woocommerce-script')).toHaveCount(0);
});
