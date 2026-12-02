import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wpSite } from './support/wp';

/**
 * Appearance → Menus. WordPress only has this screen for a classic theme, so `menus on` writes a
 * minimal one, activates it and creates the menu "E2E Main" with three links; `menus off` puts the
 * site's theme back and removes both.
 */

const ROOT = '#fd-nav-menus-page';

type Menus = { theme: string; menu: number };
type Stored = { items: string[]; locations: Record<string, number> };

let menus: Menus;

test.beforeAll(() => {
	menus = wpSite<Menus>('menus', 'on');
});

test.afterAll(() => {
	wpSite('menus', 'off');
});

const root = (page: Page) => page.locator(ROOT);
const rows = (page: Page) => page.getByTestId('menu-rows').locator('[data-row]');
const stored = () => wpSite<Stored>('menu-items', String(menus.menu));

test('the menu renders as rows, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'nav-menus.php');
	await expect(page.getByRole('heading', { name: 'Menus', level: 1 })).toBeVisible();
	await expect(rows(page)).toHaveCount(3);
	await expect(root(page).getByRole('button', { name: 'Save menu' })).toBeDisabled();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('items are rearranged into levels, a link is added, and the menu is given its location', async ({ page }) => {
	await openAdmin(page, 'nav-menus.php');
	await expect(rows(page)).toHaveCount(3);

	// Contact goes under About.
	await root(page).getByRole('button', { name: 'Move “E2E Contact” under the item above' }).click();
	await expect(page.locator('[data-row="E2E Contact"]')).toHaveAttribute('data-depth', '1');

	// About, with Contact under it, goes above Home.
	await root(page).getByRole('button', { name: 'Move “E2E About” up' }).click();

	// A new custom link.
	const add = page.getByTestId('menu-add');

	await add.getByRole('radio', { name: 'Custom link' }).click();
	await add.getByLabel('Link text').fill('E2E Blog');
	await add.getByLabel('URL').fill('https://example.test/blog');
	await add.getByRole('button', { name: 'Add to menu' }).click();
	await expect(rows(page)).toHaveCount(4);

	await page.getByTestId('menu-settings').getByRole('checkbox', { name: 'Primary menu' }).check();
	await root(page).getByRole('button', { name: 'Save menu' }).click();
	await expect(page.getByText('Menu saved')).toBeVisible();

	const after = stored();

	expect(after.items).toEqual(['E2E About', 'E2E About > E2E Contact', 'E2E Home', 'E2E Blog']);
	expect(after.locations.primary).toBe(menus.menu);

	// And the site shows it.
	const home = await page.request.get('/');

	expect(await home.text()).toContain('E2E Blog');
});

test('an item is renamed and another removed', async ({ page }) => {
	await openAdmin(page, 'nav-menus.php');
	await expect(rows(page).first()).toBeVisible();

	await root(page).getByRole('button', { name: 'Edit “E2E Home”' }).click();
	await root(page).getByLabel('Navigation label').fill('E2E Start');

	// Whatever the spec before left, Contact is in the menu: it came with the fixture.
	await root(page).getByRole('button', { name: 'Edit “E2E Contact”' }).click();
	await root(page).getByRole('button', { name: 'Remove from the menu' }).click();

	await root(page).getByRole('button', { name: 'Save menu' }).click();
	await expect(page.getByText('Menu saved')).toBeVisible();

	const after = stored().items;

	expect(after).toContain('E2E Start');
	expect(after.some((title) => title.endsWith('E2E Contact'))).toBe(false);
});

test('the native screen stays one argument away', async ({ page }) => {
	await openAdmin(page, 'nav-menus.php?fd_classic=1');

	await expect(page.locator(ROOT)).toHaveCount(0);
	await expect(page.locator('#nav-menus-frame')).toBeAttached();
});
