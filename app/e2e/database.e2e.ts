import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wp } from './support/wp';

/**
 * The database explorer: the tables, a table's rows stacked on top of the list on a phone and beside
 * it on a desktop, and a read-only query. Nothing is dropped.
 */

const ROOT = '#fd-database-page';
const PAGE = 'admin.php?page=flexify-dashboard-database-explorer';

/** The link of a table in the list: its name, then its row count. */
const tableLink = (name: string) => new RegExp(`^${name} [0-9]+$`);

let options = '';

test.beforeAll(() => {
	options = wp<{ options: string }>('admin', 'on').options;
});

test.afterAll(() => {
	wp('admin', 'off');
});

test('the explorer renders the tables, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, PAGE);
	await expect(page.getByRole('heading', { name: 'Database', level: 1 })).toBeVisible();
	await expect(page.getByRole('link', { name: tableLink(options) })).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('a table opens with its rows, and back returns to the list', async ({ page }) => {
	await openAdmin(page, PAGE);
	await page.getByRole('link', { name: tableLink(options) }).click();

	await expect(page).toHaveURL(new RegExp(`table=${options}`));
	await expect(page.getByRole('heading', { name: options, level: 1 })).toBeVisible();
	await expect(page.getByText('siteurl').filter({ visible: true }).first()).toBeVisible();
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);

	await page.goBack();
	await expect(page.getByRole('heading', { name: 'Database', level: 1 })).toBeVisible();
});

test('a SELECT runs, and nothing else does', async ({ page }) => {
	await openAdmin(page, `${PAGE}#/?table=${options}&tab=query`);

	const box = page.getByRole('textbox', { name: 'Query' });

	await box.fill(`DELETE FROM ${options}`);
	await expect(page.getByText('Only SELECT is allowed.')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Run' })).toBeDisabled();

	await box.fill(`SELECT option_name FROM ${options} WHERE option_name = 'siteurl'`);
	await page.getByRole('button', { name: 'Run' }).click();
	await expect(page.getByText(/1 row\(s\)/)).toBeVisible();
	await expectNoHorizontalScroll(page);
});
