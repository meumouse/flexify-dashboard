import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wp } from './support/wp';

/**
 * The role editor: the roles of the site, a role's capabilities stacked on top of the list, and a role
 * created, given a capability and deleted. The roles WordPress ships are never touched.
 */

const ROOT = '#fd-role-editor-page';
const PAGE = 'admin.php?page=flexify-dashboard-role-editor';

test.beforeAll(() => {
	wp('admin', 'on');
});

test.afterAll(() => {
	wp('admin', 'off');
});

test('the role editor renders the roles, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, PAGE);
	await expect(page.getByRole('heading', { name: 'Roles', level: 1 })).toBeVisible();
	await expect(page.getByRole('link', { name: /Administrator/ })).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('a role is created, given a capability, and deleted', async ({ page }) => {
	await openAdmin(page, PAGE);
	await page.locator(ROOT).getByRole('button', { name: 'Add role', exact: true }).first().click();

	const dialog = page.getByRole('dialog', { name: 'Add a role' });

	await dialog.getByLabel('Name').fill('E2E Role');
	await expect(dialog.getByLabel('Slug')).toHaveValue('e2e_role');
	await dialog.getByRole('button', { name: 'Add role' }).click();

	await expect(page).toHaveURL(/#\/role\/e2e_role/);
	await expect(page.getByRole('heading', { name: 'E2E Role', level: 1 })).toBeVisible();

	await page.getByRole('searchbox', { name: 'Search capabilities' }).fill('read');
	await page.getByRole('checkbox', { name: 'read', exact: true }).check();
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('Role updated')).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);

	await page.goBack();
	await page.getByRole('button', { name: 'Actions for E2E Role' }).click();
	await page.getByRole('menuitem', { name: 'Delete' }).click();
	await page.getByRole('dialog', { name: 'Delete this role?' }).getByRole('button', { name: 'Delete' }).click();

	await expect(page.getByText('Role deleted')).toBeVisible();
	await expect(page.getByRole('link', { name: /E2E Role/ })).toHaveCount(0);
});
