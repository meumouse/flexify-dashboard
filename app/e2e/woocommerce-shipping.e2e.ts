import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wp } from './support/wp';

/**
 * Shipping settings (Vue): zones with their regions, postcodes and methods, shipping classes, and the
 * shipping options drawn from the schema. Everything the specs create is named `E2E …` and removed by
 * `woo-settings off`.
 */

const ROOT = '#fd-store-settings-page';
const SHIPPING = 'admin.php?page=wc-settings&tab=shipping';

interface Shipping {
	zones: { name: string; locations: string[]; methods: { id: string; enabled: boolean; cost: string }[] }[];
	classes: string[];
}

/** Pick an option of a searchable select by typing part of its name. */
async function choose(page: Page, combobox: string, search: string, option: string): Promise<void> {
	await page.locator(ROOT).getByRole('combobox', { name: combobox }).click();
	await page.getByRole('searchbox', { name: 'Search options' }).fill(search);
	await page.getByRole('option', { name: option, exact: true }).click();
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

	test('the zones list renders, accessible and within the width', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, SHIPPING);
		await expect(page.getByRole('heading', { name: 'Shipping', level: 1 })).toBeVisible();
		await expect(page.locator(ROOT).getByRole('link', { name: 'Everywhere else' })).toBeVisible();

		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);
		expect(errors).toEqual([]);
	});

	test('a zone is created with a state and postcodes, and gets a flat rate', async ({ page }) => {
		// WooCommerce's own "add zone" link opens the new zone here.
		await openAdmin(page, `${SHIPPING}&zone_id=new`);
		await expect(page.getByRole('heading', { name: 'New shipping zone' })).toBeVisible();

		await page.getByLabel('Zone name').fill('E2E Sul');
		await choose(page, 'Regions', 'Paraná', 'Brazil — Paraná');
		await page.getByRole('switch', { name: 'Limit to specific postcodes' }).click();
		await page.getByLabel('Postcodes', { exact: true }).fill('80000*\n81000...82000');
		await page.getByRole('button', { name: 'Create zone' }).click();

		await expect(page).toHaveURL(/#\/zone\/\d+$/);
		await expect(page.getByText('Zone created')).toBeVisible();

		await page.getByRole('button', { name: 'Add method' }).click();
		await page.getByRole('dialog').getByRole('radio', { name: /^Flat rate/ }).check();
		await page.getByRole('dialog').getByRole('button', { name: 'Add method' }).click();

		const panel = page.getByRole('dialog', { name: /^Edit Flat rate/ });

		// Exact: a store with shipping classes has one more cost field per class.
		await panel.getByLabel('Cost', { exact: true }).fill('15');
		await panel.getByRole('button', { name: 'Save changes' }).click();
		await expect(page.getByText('Shipping method saved')).toBeVisible();
		await expectAccessible(page, ROOT);

		const zone = wp<Shipping>('woo-settings', 'shipping').zones.find((item) => item.name === 'E2E Sul');

		expect(zone?.locations).toEqual(['state:BR:PR', 'postcode:80000*', 'postcode:81000...82000']);
		expect(zone?.methods).toEqual([{ id: 'flat_rate', enabled: true, cost: '15' }]);
	});

	test('a method is switched off from the zone, and the list shows the zone', async ({ page }) => {
		await openAdmin(page, SHIPPING);
		await page.locator(ROOT).getByRole('link', { name: 'E2E Sul' }).click();
		await page.getByRole('switch', { name: 'Flat rate enabled' }).click();

		await expect.poll(() => wp<Shipping>('woo-settings', 'shipping').zones[0]?.methods[0]?.enabled).toBe(false);

		await page.getByRole('link', { name: 'All zones' }).click();
		// The whole text of the zone: another zone of the store may cover Paraná too.
		await expect(page.locator(ROOT).getByText('Brazil — Paraná, 80000*, 81000...82000').filter({ visible: true })).toBeVisible();
	});

	test('a shipping class is added and deleted', async ({ page }) => {
		await openAdmin(page, `${SHIPPING}&section=classes`);
		await page.getByRole('button', { name: 'Add shipping class' }).click();
		await page.getByRole('dialog').getByLabel('Name').fill('E2E Volumoso');
		await page.getByRole('dialog').getByRole('button', { name: 'Add shipping class' }).click();

		// The table and its phone cards are both in the page; only one of them shows.
		const created = page.locator(ROOT).getByRole('button', { name: 'E2E Volumoso', exact: true }).filter({ visible: true });

		await expect(created).toBeVisible();
		expect(wp<Shipping>('woo-settings', 'shipping').classes).toEqual(['E2E Volumoso']);

		await page.getByRole('button', { name: 'Delete E2E Volumoso' }).filter({ visible: true }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
		await expect(created).toHaveCount(0);
		await expectNoHorizontalScroll(page);
	});

	test('the shipping options come from the schema', async ({ page }) => {
		await openAdmin(page, `${SHIPPING}&section=options`);
		await expect(page.locator(ROOT).getByRole('heading', { name: 'Shipping settings' })).toBeVisible();
		await expect(page.getByRole('radio', { name: /Default to customer billing address/ })).toBeVisible();
	});
});
