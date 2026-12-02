import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wp } from './support/wp';

/**
 * The users screen: the list in cards on a phone and a table elsewhere, a user's page stacked on top
 * of it with the back gesture returning to the list, and adding then deleting someone.
 */

const ROOT = '#fd-users-page';

test.beforeAll(() => {
	wp('admin', 'on');
});

test.afterAll(() => {
	wp('admin', 'off');
});

test('the users screen renders the list, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'users.php');
	await expect(page.getByRole('heading', { name: 'Users', level: 1 })).toBeVisible();
	await expect(page.getByRole('link', { name: /E2E Member/ })).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('a user opens on top of the list, and back returns to it', async ({ page }) => {
	await openAdmin(page, 'users.php');
	await page.getByRole('link', { name: /E2E Member/ }).click();

	await expect(page).toHaveURL(/#\/user\/\d+/);
	await expect(page.getByRole('heading', { name: 'E2E Member', level: 2 })).toBeVisible();
	await expect(page.getByText('Not signed in anywhere')).toBeVisible();
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);

	await page.goBack();
	await expect(page.getByRole('heading', { name: 'Users', level: 1 })).toBeVisible();
});

test('the role filter travels in the address and narrows the list', async ({ page }) => {
	await openAdmin(page, 'users.php#/?role=subscriber');

	await expect(page.getByRole('link', { name: /E2E Member/ })).toBeVisible();
	await expect(page.getByRole('link', { name: /E2E Admin/ })).toHaveCount(0);
	await expect(page.getByRole('button', { name: /Role: .*Remove this filter/ })).toBeVisible();
});

test('a user can be added and then deleted, their content kept', async ({ page }) => {
	await openAdmin(page, 'users.php');
	await page.locator(ROOT).getByRole('button', { name: 'Add user', exact: true }).first().click();

	const dialog = page.getByRole('dialog', { name: 'Add a user' });

	await dialog.getByLabel('Username').fill('fd_e2e_created');
	await dialog.getByLabel('Email').fill('fd_e2e_created@example.test');
	// The password is generated, never typed.
	await dialog.getByRole('button', { name: 'Generate' }).click();
	await dialog.getByRole('button', { name: 'Add user' }).click();

	await expect(page).toHaveURL(/#\/user\/\d+/);
	await expect(page.getByRole('heading', { name: 'fd_e2e_created', level: 2 })).toBeVisible();

	await page.getByRole('button', { name: 'Delete user' }).click();

	const confirm = page.getByRole('dialog', { name: 'Delete these users?' });

	await expect(confirm.getByRole('radio', { name: 'Give their content to someone else' })).toBeChecked();
	await confirm.getByRole('button', { name: 'Delete', exact: true }).click();

	await expect(page.getByRole('heading', { name: 'Users', level: 1 })).toBeVisible();
	await expect(page.getByRole('link', { name: /fd_e2e_created/ })).toHaveCount(0);
});
