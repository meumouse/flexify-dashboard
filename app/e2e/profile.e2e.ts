import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { fixture, wp, wpSite } from './support/wp';

/**
 * The current user's own profile (`profile.php`), application passwords, and "Add user" landing on
 * the dialog of the users list.
 *
 * `admin on` turns the plugin's users screen on; `admin off` puts the settings back. The application
 * password created here belongs to the E2E user, who is deleted at teardown.
 */

const ROOT = '#fd-users-page';

test.beforeAll(() => {
	wp('admin', 'on');
});

test.afterAll(() => {
	wp('admin', 'off');
});

const root = (page: Page) => page.locator(ROOT);

test('the profile page is the current user, without what is not theirs to change', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'profile.php');
	await expect(page).toHaveURL(new RegExp(`profile\\.php#/user/${fixture().user.id}$`));
	await expect(page.getByRole('heading', { name: 'Your profile', level: 1 })).toBeVisible();
	// The profile is read in cards; a form opens from "Edit".
	await expect(page.getByTestId('user-profile')).toContainText('E2E Admin');

	// Nobody re-roles or deletes themself from their own profile.
	await expect(root(page).getByRole('group', { name: 'Roles' })).toHaveCount(0);
	await expect(root(page).getByRole('button', { name: 'Delete user' })).toHaveCount(0);

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('a change to the own profile is saved', async ({ page }, testInfo) => {
	// One value per width: the three projects share the user, and the card has to show what this
	// run saved rather than what another left there.
	const lastName = `Profile ${testInfo.project.name}`;

	await openAdmin(page, 'profile.php');

	await page.getByTestId('user-profile').getByRole('button', { name: 'Edit', exact: true }).click();

	const form = page.getByRole('dialog', { name: 'Edit personal information' });

	// The phone is kept in the international form, whatever country the field opens on.
	await form.getByLabel('Phone').fill('+5511961234567');
	await form.getByLabel('Last name').fill(lastName);
	await form.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('User updated')).toBeVisible();
	await expect(page.getByTestId('user-profile')).toContainText(lastName);
	await expect(page.getByTestId('user-profile')).toContainText('+5511961234567');

	expect(wpSite<{ value: string }>('user-meta', String(fixture().user.id), 'last_name').value).toBe(lastName);
});

test('an application password is shown once, listed, and revoked', async ({ page }) => {
	await openAdmin(page, 'profile.php');

	const card = page.getByTestId('app-passwords');

	await card.getByLabel('New application password').fill('E2E script');
	await card.getByRole('button', { name: 'Create' }).click();

	await expect(page.getByTestId('app-password-created')).toContainText('E2E script');
	await expect(card.getByRole('listitem').filter({ hasText: 'E2E script' })).toBeVisible();

	// A reload no longer has the password, only its name.
	await page.reload();
	await expect(page.getByTestId('app-password-created')).toHaveCount(0);

	await card.getByRole('button', { name: 'Revoke “E2E script”' }).click();
	await page.getByRole('button', { name: 'Revoke', exact: true }).click();
	await expect(page.getByText('Application password revoked')).toBeVisible();
	await expect(card.getByText('None yet.')).toBeVisible();
});

test("WordPress's own Add user link opens the dialog over the list", async ({ page }) => {
	await openAdmin(page, 'user-new.php');

	await expect(page).toHaveURL(/users\.php#\/new/);
	await expect(page.getByRole('dialog')).toBeVisible();

	await page.keyboard.press('Escape');
	await expect(page).toHaveURL(/users\.php#\/$/);
});

test('the native profile stays one argument away', async ({ page }) => {
	await openAdmin(page, 'profile.php?fd_classic=1');

	await expect(page.locator(ROOT)).toHaveCount(0);
	await expect(page.locator('#your-profile')).toBeAttached();
});

test("WordPress's own Edit user link opens that user's page", async ({ page }) => {
	await openAdmin(page, 'users.php');

	const href = await page.getByRole('link', { name: /E2E Member/ }).first().getAttribute('href');
	const id = /user\/(\d+)/.exec(href ?? '')?.[1];

	expect(id).toBeTruthy();

	await openAdmin(page, `user-edit.php?user_id=${id}`);

	await expect(page).toHaveURL(new RegExp(`users\\.php#/user/${id}$`));
	await expect(page.getByRole('heading', { name: 'E2E Member', level: 2 })).toBeVisible();
});
