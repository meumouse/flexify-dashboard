import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';

/**
 * The menu builder: the list of menus, and one menu built, renamed, saved, reloaded and deleted.
 * The reload is what proves the items reach the server (they used to be dropped on save).
 */

const ROOT = '#fd-menu-creator-app';
const SCREEN = 'admin.php?page=flexify-dashboard-menucreator';

test('the list renders without errors, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, SCREEN);
	await expect(page.getByRole('heading', { name: 'Admin menus', level: 1 })).toBeVisible();
	await expect(page.locator(ROOT).getByRole('button', { name: 'Add menu' })).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('a menu is created, an item renamed and saved, and the menu deleted', async ({ page }) => {
	const errors = collectErrors(page);
	const root = page.locator(ROOT);

	await openAdmin(page, SCREEN);
	await root.getByRole('button', { name: 'Add menu' }).click();
	await expect(page).toHaveURL(/#\/menu\/\d+/);

	// The menu this test made, by id: a menu left by an earlier run may carry the same name.
	const id = page.url().match(/#\/menu\/(\d+)/)?.[1];

	// The new menu starts from the site's own menu.
	await expect(root.getByRole('list', { name: 'Items of this menu' }).getByRole('button').first()).toBeVisible();
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);

	// The list scrolls inside its card. Its screen-reader labels used to be placed against the
	// page, where the unscrolled list would end, and the document scrolled thousands of pixels
	// past the screen into nothing.
	const pastTheScreen = await page.evaluate((selector) => {
		const screen = document.querySelector(selector)!.getBoundingClientRect();

		return document.documentElement.scrollHeight - Math.max(window.innerHeight, screen.bottom + window.scrollY);
	}, ROOT);

	expect(pastTheScreen).toBeLessThan(200);

	await root.getByLabel('Name', { exact: true }).fill('E2E menu');
	await root.getByRole('button', { name: 'Add a link' }).click();
	await root.getByLabel('Label', { exact: true }).fill('E2E link');
	await root.getByLabel('Address', { exact: true }).fill('https://example.com/');
	await expect(root.getByRole('list', { name: 'Items of this menu' }).getByRole('button', { name: 'E2E link' })).toBeVisible();
	await expectNoHorizontalScroll(page);

	await root.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByText('Menu saved').first()).toBeVisible();
	await expect(root.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();

	await page.reload();
	await expect(page.getByRole('heading', { name: 'E2E menu', level: 1 })).toBeVisible();
	await expect(root.getByRole('list', { name: 'Items of this menu' }).getByRole('button', { name: 'E2E link' })).toBeVisible();

	await root.getByRole('button', { name: 'Delete', exact: true }).click();
	await page.getByRole('dialog', { name: 'Delete this menu?' }).getByRole('button', { name: 'Delete' }).click();

	await expect(page).toHaveURL(/#\/$/);
	await expect(page.getByText('Menu deleted').first()).toBeVisible();
	await expect(root.locator(`a[href$="#/menu/${id}"]`)).toHaveCount(0);
	expect(errors).toEqual([]);
});
