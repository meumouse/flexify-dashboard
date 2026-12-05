import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wp } from './support/wp';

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
	// Another screen of the same page: the address changes and no document is requested.
	await page.goto('/wp-admin/users.php#/');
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

test('a profile field is added and filled in on a user, whose address is edited too', async ({ page }, testInfo) => {
	await openAdmin(page, 'users.php#/fields');
	await expect(page.getByRole('heading', { name: 'Profile fields', level: 1 })).toBeVisible();
	await expect(page.getByText('No profile fields yet').or(page.getByTestId('profile-fields'))).toBeVisible();

	// A run that stopped half way left its field behind, and a key cannot be added twice.
	if (await page.getByRole('button', { name: 'Remove “E2E Document”' }).count()) {
		await page.getByRole('button', { name: 'Remove “E2E Document”' }).click();
		await page.getByRole('dialog', { name: 'Remove “E2E Document”?' }).getByRole('button', { name: 'Remove', exact: true }).click();
		await expect(page.getByText('No profile fields yet')).toBeVisible();
	}

	await page.locator(ROOT).getByRole('button', { name: 'Add field', exact: true }).first().click();

	const dialog = page.getByRole('dialog', { name: 'Add field' });

	await dialog.getByLabel('Label').fill('E2E Document');
	// The key is made from the label; the values are stored under it.
	await expect(dialog.getByLabel('Key')).toHaveValue('e2e_document');
	await dialog.getByRole('button', { name: 'Add field' }).click();

	const row = page.getByTestId('profile-fields').getByRole('listitem').filter({ hasText: 'e2e_document' });

	await expect(row).toBeVisible();
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);

	await openAdmin(page, 'users.php');
	await page.getByRole('link', { name: /E2E Member/ }).click();

	// The ring is the profile's completion, counted on the server.
	await expect(page.getByTestId('profile-completion').getByRole('progressbar', { name: 'Profile completeness' })).toBeVisible();

	const card = page.getByTestId('user-custom-fields');

	// The values are read in the card; "Edit" opens the form.
	await card.getByRole('button', { name: 'Edit', exact: true }).click();

	const form = page.getByRole('dialog', { name: 'Edit additional information' });

	await form.getByLabel('E2E Document').fill('123.456.789-00');
	await form.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('User updated')).toBeVisible();
	await expect(form).toBeHidden();

	await page.reload();
	await expect(page.getByTestId('user-custom-fields')).toContainText('123.456.789-00');

	// The store's addresses are edited the same way, with the fields the store has for the country.
	const billing = page.getByTestId('user-address-billing');

	if (wooActive()) {
		const city = `Recife ${testInfo.project.name}`;

		await billing.getByRole('button', { name: 'Edit', exact: true }).click();

		const address = page.getByRole('dialog', { name: 'Edit billing address' });

		await address.getByLabel(/city/i).fill(city);
		await address.getByRole('button', { name: 'Save changes' }).click();
		await expect(page.getByText('Address updated')).toBeVisible();
		await expect(billing).toContainText(city);
	} else {
		// No store, no addresses.
		await expect(billing).toHaveCount(0);
	}
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);

	await page.goto('/wp-admin/users.php#/fields');
	await page.getByRole('button', { name: 'Remove “E2E Document”' }).click();
	await page.getByRole('dialog', { name: 'Remove “E2E Document”?' }).getByRole('button', { name: 'Remove', exact: true }).click();
	await expect(page.getByText('No profile fields yet')).toBeVisible();
});
