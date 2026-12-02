import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wpSite } from './support/wp';

/**
 * The terms screen of a taxonomy: categories (with levels, through `wp/v2`) and a taxonomy a plugin
 * registered without a REST route (through the panel's own).
 *
 * `taxonomy on` registers that taxonomy, adds a field to the category form the way a plugin would
 * and creates "E2E Parent" with "E2E Child" under it; `taxonomy off` deletes every "E2E " term.
 */

const ROOT = '#fd-taxonomies-page';

type TermInfo = { id: number; parent: number; slug: string };

test.beforeAll(() => {
	wpSite('taxonomy', 'on');
});

test.afterAll(() => {
	wpSite('taxonomy', 'off');
});

const root = (page: Page) => page.locator(ROOT);
const row = (page: Page, name: string) => root(page).locator('tr, li').filter({ hasText: name }).filter({ visible: true }).first();
const termOf = (taxonomy: string, name: string) => wpSite<TermInfo>('term', taxonomy, name);

async function search(page: Page, text: string): Promise<void> {
	await root(page).getByRole('searchbox').fill(text);
	await expect(page).toHaveURL(new RegExp(`search=${encodeURIComponent(text).replace(/%20/g, '(%20|\\+)')}`));
}

test('categories render as a tree, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'edit-tags.php?taxonomy=category');
	await expect(page.getByRole('heading', { name: 'Categories', level: 1 })).toBeVisible();
	await expect(row(page, 'E2E Parent')).toBeVisible();
	await expect(row(page, 'E2E Child')).toBeVisible();

	// What a plugin echoes into the native form is named, with the way to it.
	await expect(page.getByTestId('plugin-extras')).toContainText('fields in the form');

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('a category is added under a parent, renamed and deleted', async ({ page }) => {
	await openAdmin(page, 'edit-tags.php?taxonomy=category');

	await root(page).getByRole('button', { name: /^Add/ }).click();

	const dialog = page.getByRole('dialog');

	await dialog.getByLabel('Name').fill('E2E Added');
	await dialog.getByRole('combobox').click();
	await page.getByRole('option', { name: 'E2E Parent' }).click();
	await dialog.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(page.getByText('Term added')).toBeVisible();

	const added = termOf('category', 'E2E Added');

	expect(added.id).toBeGreaterThan(0);
	expect(added.parent).toBe(termOf('category', 'E2E Parent').id);

	// WordPress's own link to a term lands on the term's dialog.
	await openAdmin(page, `term.php?taxonomy=category&tag_ID=${added.id}`);
	await expect(page).toHaveURL(new RegExp(`edit-tags\\.php\\?taxonomy=category.*#/term/${added.id}`));
	await expect(dialog.getByLabel('Name')).toHaveValue('E2E Added');

	await dialog.getByLabel('Name').fill('E2E Renamed');
	await dialog.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('Term updated')).toBeVisible();
	expect(termOf('category', 'E2E Renamed').id).toBe(added.id);

	await search(page, 'E2E Renamed');
	await row(page, 'E2E Renamed').getByRole('button', { name: 'Actions for E2E Renamed' }).click();
	await page.getByRole('menuitem', { name: 'Delete' }).click();
	await page.getByRole('button', { name: 'Delete', exact: true }).last().click();
	await expect(page.getByText('Term deleted')).toBeVisible();
	expect(termOf('category', 'E2E Renamed').id).toBe(0);
});

test('a name that already exists is said under the field', async ({ page }) => {
	await openAdmin(page, 'edit-tags.php?taxonomy=category#/new');

	const dialog = page.getByRole('dialog');

	await dialog.getByLabel('Name').fill('E2E Parent');
	await dialog.getByRole('button', { name: 'Add', exact: true }).click();

	await expect(dialog.getByText(/already exists/i)).toBeVisible();
});

test('a taxonomy without a REST route works through the panel', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'edit-tags.php?taxonomy=fd_e2e_genre');
	await expect(page.getByRole('heading', { name: 'Genres', level: 1 })).toBeVisible();

	await root(page).getByRole('button', { name: 'Add Genre' }).click();
	await page.getByRole('dialog').getByLabel('Name').fill('E2E Rock');
	await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
	await expect(page.getByText('Term added')).toBeVisible();
	await expect(row(page, 'E2E Rock')).toBeVisible();

	expect(termOf('fd_e2e_genre', 'E2E Rock').slug).toBe('e2e-rock');

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('the native terms screen stays one argument away', async ({ page }) => {
	await openAdmin(page, 'edit-tags.php?taxonomy=category&fd_classic=1');

	await expect(page.locator(ROOT)).toHaveCount(0);
	await expect(page.locator('#addtag')).toBeAttached();
});
