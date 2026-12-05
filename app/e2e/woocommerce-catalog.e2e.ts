import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wp } from './support/wp';

/**
 * The rest of the catalog (Vue): brands, the editor's barcode, brand and custom fields, reviews,
 * stock, and the CSV export and import through WooCommerce's own machinery. The store is the
 * fixture's (`woo-data on`); what the specs add is named `E2E …` and removed with it.
 */

const ROOT = '#fd-products-page';

interface WooData {
	products: { simple: number };
	paths: { products: string };
}

interface StoredProduct {
	gtin: string;
	brands: string[];
	color: string;
	stock: number | null;
}

let data: WooData;

/**
 * A route of the products screen. Going from one route to another of the same page only changes the
 * hash, which is no page load (and has no HTTP status to check), so the page is reloaded first.
 */
async function open(page: Page, route: string): Promise<void> {
	await page.goto('about:blank');
	await openAdmin(page, `${data.paths.products}#${route}`);
}

test.describe('with WooCommerce', () => {
	test.skip(!wooActive(), 'WooCommerce is off in this pass');
	test.describe.configure({ mode: 'serial' });

	test.beforeAll(() => {
		data = wp<WooData>('woo-data', 'on');
	});

	test.afterAll(() => {
		wp('woo-data', 'off');
	});

	test('a brand is created, and the editor saves a barcode, the brand and a custom field', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, 'edit-tags.php?taxonomy=product_brand&post_type=product');
		await expect(page.getByRole('heading', { name: 'Brands', level: 1 })).toBeVisible();
		await page.getByRole('button', { name: 'Add brand' }).first().click();
		await page.getByRole('dialog').getByLabel('Name').fill('E2E Marca');
		await page.getByRole('dialog').getByRole('button', { name: 'Add brand' }).click();
		await expect(page.getByText('Brand created')).toBeVisible();
		await expectAccessible(page, ROOT);

		await open(page, `/product/${data.products.simple}`);
		await page.getByLabel('GTIN, UPC, EAN or ISBN').fill('7891234567895');
		await page.locator(ROOT).getByRole('combobox', { name: 'Brands' }).click();
		await page.getByRole('option', { name: 'E2E Marca', exact: true }).click();
		await page.getByRole('button', { name: 'Add custom field' }).click();
		await page.getByRole('group', { name: 'Custom fields' }).getByLabel('Name').last().fill('e2e_color');
		await page.getByRole('group', { name: 'Custom fields' }).getByLabel('Value').last().fill('azul');
		await page.getByRole('button', { name: /^(Save|Update)/ }).first().click();
		await expect(page.getByText(/Product (saved|updated)/)).toBeVisible();

		const stored = wp<StoredProduct>('woo-product', String(data.products.simple));

		expect(stored).toMatchObject({ gtin: '7891234567895', brands: ['E2E Marca'], color: 'azul' });
		expect(errors).toEqual([]);
	});

	test('every catalog screen WooCommerce registers an address for draws its view there', async ({ page }) => {
		const errors = collectErrors(page);
		const views = [
			['edit-tags.php?taxonomy=product_cat&post_type=product', 'Product categories'],
			['edit-tags.php?taxonomy=product_tag&post_type=product', 'Product tags'],
			['edit-tags.php?taxonomy=product_brand&post_type=product', 'Brands'],
			['edit.php?post_type=product&page=product_attributes', 'Attributes'],
			['edit.php?post_type=product&page=product-reviews', 'Reviews'],
			['edit.php?post_type=shop_coupon', 'Coupons'],
			['edit.php?post_type=product&page=product_importer', 'Import products'],
			['edit.php?post_type=product&page=product_exporter', 'Export products'],
		];

		for (const [address, title] of views) {
			await openAdmin(page, address);
			await expect(page.locator(ROOT).getByRole('heading', { name: title, level: 1 })).toBeVisible();
			await expectNoHorizontalScroll(page);
			// Leaving with a request in flight cancels it, and the browser logs that as an error.
			await page.waitForLoadState('networkidle');
		}

		// WooCommerce's own script on the coupons address registers its store twice, natively too.
		expect(errors.filter((error) => !error.includes('wc/marketing'))).toEqual([]);

		// The native screen stays one argument away.
		await openAdmin(page, 'edit-tags.php?taxonomy=product_cat&post_type=product&fd_classic=1');
		await expect(page.locator(ROOT)).toHaveCount(0);
	});

	test('the products menu opens a view at its address without loading a document, and an old route follows', async ({ page }) => {
		await openAdmin(page, data.paths.products);
		await page.evaluate(() => Object.assign(window, { fdSameDocument: true }));
		await page.locator(ROOT).getByRole('button', { name: 'More', exact: true }).first().click();
		await page.getByRole('menuitem', { name: 'Categories' }).click();
		await expect(page).toHaveURL(/edit-tags\.php\?taxonomy=product_cat&post_type=product/);
		await expect(page.locator(ROOT).getByRole('heading', { name: 'Product categories', level: 1 })).toBeVisible();
		expect(await page.evaluate(() => (window as { fdSameDocument?: boolean }).fdSameDocument)).toBe(true);
		await expectAccessible(page, ROOT);

		// A link from before the views had addresses of their own, with its filter.
		await page.goto('about:blank');
		await openAdmin(page, `${data.paths.products}#/reviews?status=hold`);
		await expect(page).toHaveURL(/page=product-reviews#\/\?status=hold/);
		await expect(page.getByRole('tab', { name: 'Pending' })).toHaveAttribute('aria-selected', 'true');
	});

	test('a pending review is approved and answered', async ({ page }) => {
		await openAdmin(page, 'edit.php?post_type=product&page=product-reviews');
		await page.getByRole('tab', { name: 'Pending' }).click();

		const review = page.getByRole('list', { name: 'Reviews' }).getByRole('listitem').filter({ hasText: 'E2E Leitora' });

		await expect(review.getByRole('img', { name: 'Rated 4 out of 5' })).toBeVisible();
		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);

		await review.getByRole('button', { name: 'Approve' }).click();
		await expect(page.getByText('Review approved')).toBeVisible();

		await page.getByRole('tab', { name: 'Approved' }).click();
		await page.getByRole('list', { name: 'Reviews' }).getByRole('listitem').filter({ hasText: 'E2E Leitora' }).getByRole('button', { name: 'Reply' }).click();
		await page.getByRole('dialog').getByLabel('Your reply').fill('Obrigado!');
		await page.getByRole('dialog').getByRole('button', { name: 'Send reply' }).click();
		await expect(page.getByText('Reply sent')).toBeVisible();
	});

	test('stock is changed from the stock report', async ({ page }) => {
		// The report is ordered by quantity: on a site with more products than the fixture's, the
		// product without stock management is not on a page of 25.
		await open(page, '/stock?type=all&per_page=100');

		const quantity = page.getByLabel('Quantity of E2E Camiseta', { exact: true }).filter({ visible: true });

		await quantity.fill('7');
		await page.getByRole('button', { name: 'Save the quantity of E2E Camiseta' }).filter({ visible: true }).click();
		await expect(page.getByText('Stock of E2E Camiseta saved')).toBeVisible();
		expect(wp<StoredProduct>('woo-product', String(data.products.simple)).stock).toBe(7);
		await expectAccessible(page, ROOT);
	});

	test('products export to a CSV file and a file imports back', async ({ page }) => {
		await openAdmin(page, 'edit.php?post_type=product&page=product_exporter');

		const download = page.waitForEvent('download');

		await page.getByRole('button', { name: 'Generate CSV' }).click();
		expect((await download).suggestedFilename()).toMatch(/\.csv$/);

		await openAdmin(page, 'edit.php?post_type=product&page=product_importer');
		await page.locator(`${ROOT} input[type=file]`).setInputFiles({
			name: 'e2e-products.csv',
			mimeType: 'text/csv',
			buffer: Buffer.from('Type,SKU,Name,Published,Regular price\nsimple,E2E-IMP,E2E Importado,1,10\n'),
		});
		await expect(page.getByText('5 of 5 columns were recognised.')).toBeVisible();
		await page.getByRole('button', { name: 'Run the import' }).click();
		await expect(page.getByText('Import finished')).toBeVisible({ timeout: 30_000 });
		await expectNoHorizontalScroll(page);
	});
});
