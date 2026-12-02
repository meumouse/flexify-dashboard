import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wp } from './support/wp';

/**
 * Tax settings (Vue): the options from the schema with the tax classes beside them, and a class's
 * rates edited as a list, saved in one batch and imported from a CSV file. Rates and classes the
 * specs create are named `E2E …` and removed by `woo-settings off`.
 */

const ROOT = '#fd-store-settings-page';
const TAX = 'admin.php?page=wc-settings&tab=tax';

test.describe('with WooCommerce', () => {
	test.skip(!wooActive(), 'WooCommerce is off in this pass');
	test.describe.configure({ mode: 'serial' });

	test.beforeAll(() => {
		wp('woo-settings', 'on');
	});

	test.afterAll(() => {
		wp('woo-settings', 'off');
	});

	test('the options and the tax classes render together, accessible and within the width', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, TAX);
		await expect(page.getByRole('heading', { name: 'Tax', level: 1 })).toBeVisible();
		await expect(page.getByRole('list', { name: 'Tax classes' })).toBeVisible();
		await expect(page.getByRole('radio', { name: /Yes, I will enter prices inclusive of tax/ })).toBeVisible();
		// The classes field of the schema is not saved with the section, so it is not drawn as an input.
		await expect(page.locator('[data-setting="woocommerce_tax_classes"]')).toHaveCount(0);

		await page.getByLabel('New tax class').fill('E2E Livros');
		await page.getByRole('button', { name: 'Add tax class' }).click();
		await expect(page.getByRole('list', { name: 'Tax classes' }).getByText('E2E Livros')).toBeVisible();

		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);
		expect(errors).toEqual([]);
	});

	test('the tax options save through the schema', async ({ page }) => {
		await openAdmin(page, TAX);
		await page.getByLabel('Price display suffix').fill('E2E');
		await page.getByRole('button', { name: 'Save changes' }).click();
		await expect(page.getByText('Settings saved')).toBeVisible();
		await page.reload();
		await expect(page.getByLabel('Price display suffix')).toHaveValue('E2E');
		await page.getByLabel('Price display suffix').fill('');
		await page.getByRole('button', { name: 'Save changes' }).click();
		await expect(page.getByText('Settings saved')).toBeVisible();
	});

	test('standard rates are added, imported from a CSV and saved in one batch', async ({ page }) => {
		await openAdmin(page, `${TAX}&section=standard`);
		await page.getByRole('button', { name: 'Add rate' }).click();

		const row = page.getByRole('list', { name: 'Tax rates' }).getByRole('group').last();

		await row.getByLabel('Country code').fill('br');
		await row.getByLabel('State code').fill('PR');
		await row.getByLabel('Rate %').fill('18');
		await row.getByLabel('Tax name').fill('E2E ICMS');

		await page.locator(`${ROOT} input[type=file]`).setInputFiles({
			name: 'rates.csv',
			mimeType: 'text/csv',
			buffer: Buffer.from('Country code,State code,Postcode / ZIP,City,Rate %,Tax name,Priority,Compound,Shipping,Tax class\nBR,SP,*,*,12,E2E SP,1,0,1,\n'),
		});
		await expect(page.getByText('1 rates imported. Save to keep them.')).toBeVisible();

		await page.getByRole('button', { name: 'Save rates' }).click();
		await expect(page.getByText('Tax rates saved')).toBeVisible();
		await expectAccessible(page, ROOT);

		const stored = wp<{ rates: string[] }>('woo-settings', 'taxes').rates;

		expect(stored).toEqual(expect.arrayContaining(['BR:PR:18.0000', 'BR:SP:12.0000']));
	});
});
