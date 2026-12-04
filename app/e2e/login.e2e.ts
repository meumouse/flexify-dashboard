import { expect, test, type Locator } from '@playwright/test';
import { storageStatePath } from './support/global-setup';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wp } from './support/wp';

/**
 * The login screen, as somebody who is not signed in sees it: a fresh browser without the test
 * administrator's cookies. The plugin's screen is turned on for the spec (`style_login`) and put back
 * afterwards. Nothing is submitted and no password is typed.
 */

test.use({ storageState: { cookies: [], origins: [] } });

const ROOT = '#fd-login-app';

test.beforeAll(() => {
	wp('login', 'on');
});

test.afterAll(() => {
	wp('login', 'off');
});

test('the login form renders without errors, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);
	const response = await page.goto('/wp-login.php');

	expect(response?.status()).toBeLessThan(400);
	await expect(page.locator('body')).toHaveClass(/fd-modern-login-mounted/);
	await expect(page.getByRole('heading', { name: 'Sign in', level: 1 })).toBeVisible();
	await expect(page.locator('#fd-login-app').getByLabel('Username or email', { exact: true })).toBeVisible();
	await expect(page.locator('#fd-login-app').getByLabel('Password', { exact: true })).toBeVisible();
	// WordPress's own form stays in the page as the fallback, hidden.
	await expect(page.locator('#flexify-dashboard-login-fallback')).toBeHidden();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('signing in waits for both fields, and a reset carries the username over', async ({ page }) => {
	await page.goto('/wp-login.php');

	const submit = page.locator(ROOT).getByRole('button', { name: 'Sign in' });

	await expect(submit).toBeDisabled();
	await page.locator('#fd-login-app').getByLabel('Username or email', { exact: true }).fill('e2e-nobody');
	await expect(submit).toBeDisabled();

	await page.getByRole('button', { name: 'I forgot my password' }).click();
	await expect(page.getByRole('heading', { name: 'Reset your password', level: 1 })).toBeVisible();
	await expect(page.locator('#fd-login-app').getByLabel('Username or email', { exact: true })).toHaveValue('e2e-nobody');
	await expect(page.getByRole('button', { name: 'Send the link' })).toBeEnabled();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
});

/**
 * Type a Brazilian number the way a person does: the country from the list, then the national
 * number. The country the field opens on depends on the site (the store's, or the language's).
 */
async function typeNumber(form: Locator, number: string): Promise<void> {
	await form.locator('.iti__selected-country').click();
	await form.locator('.iti__country[data-country-code="br"]').click();
	await form.getByLabel('WhatsApp', { exact: true }).pressSequentially(number.slice(3));
}

test.describe('signing in with WhatsApp', () => {
	let phone = '';
	let editor = 0;

	test.beforeAll(() => {
		const fixture = wp<{ available: boolean; phone?: string; user?: number }>('login-whatsapp', 'on');

		// With the real Joinotify active the fixture changes nothing: the spec would send real codes.
		test.skip(!fixture.available, 'Joinotify is active on this site');
		phone = fixture.phone ?? '';
		editor = fixture.user ?? 0;
	});

	test.afterAll(() => {
		wp('login-whatsapp', 'off');
	});

	test('an editor asks for a code, types it and lands in the admin', async ({ page }) => {
		const errors = collectErrors(page);

		await page.goto('/wp-login.php');
		await page.locator(ROOT).getByRole('button', { name: 'Sign in with WhatsApp' }).click();

		const form = page.locator('[data-fd-component="whatsapp-login"]');
		const send = form.getByRole('button', { name: 'Send code' });

		await expect(send).toBeDisabled();
		await expect(form.locator('[data-fd-variant="phone"][data-fd-ready]')).toBeVisible();
		await typeNumber(form, phone);
		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);
		await send.click();

		await expect(form).toHaveAttribute('data-fd-step', 'code');
		await expect(form.getByText(/Enter the 6-digit code we sent to the WhatsApp \+5511/)).toBeVisible();
		await expect(form.getByRole('button', { name: /Resend code in/ })).toBeDisabled();
		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);

		// The stand-in for Joinotify keeps the code instead of sending it.
		const { code } = wp<{ code: string }>('login-whatsapp', 'code');

		expect(code).toMatch(/^\d{6}$/);
		// Asserted here: what the admin logs for an editor once they are in is not this screen's.
		expect(errors).toEqual([]);
		await form.getByLabel('Verification code', { exact: true }).fill(code);

		await page.waitForURL(/\/wp-admin\//);
		await expect(page.locator('body')).toHaveClass(/wp-admin/);
	});

	test('a number nobody has is refused under the field, and the password form is one click away', async ({ page }) => {
		await page.goto('/wp-login.php');
		await page.locator(ROOT).getByRole('button', { name: 'Sign in with WhatsApp' }).click();

		const form = page.locator('[data-fd-component="whatsapp-login"]');

		await expect(form.locator('[data-fd-variant="phone"][data-fd-ready]')).toBeVisible();
		await typeNumber(form, '+5511960009999');
		await form.getByRole('button', { name: 'Send code' }).click();

		await expect(form.getByText('This number cannot be used to sign in.', { exact: false })).toBeVisible();
		await expect(form).toHaveAttribute('data-fd-step', 'phone');
		await expectAccessible(page, ROOT);

		await form.getByRole('button', { name: 'Sign in with your password' }).click();
		await expect(page.locator(ROOT).getByLabel('Password', { exact: true })).toBeVisible();
	});

	test.describe('the number in the profile', () => {
		// The one part of this spec somebody signed in does: the test administrator.
		test.use({ storageState: storageStatePath });

		test('an administrator changes the number a user signs in with', async ({ page }) => {
			await openAdmin(page, `users.php#/user/${editor}`);

			const row = page.locator('[data-fd-component="user-whatsapp"]');

			await expect(row.locator('[data-fd-whatsapp-number]')).toHaveText(phone);
			await row.getByRole('button', { name: 'Change number' }).click();

			const dialog = page.getByRole('dialog', { name: 'WhatsApp number' });
			const field = dialog.getByLabel('WhatsApp', { exact: true });

			await expect(dialog.locator('[data-fd-variant="phone"][data-fd-ready]')).toBeVisible();
			await expectNoHorizontalScroll(page);
			await expectAccessible(page, '#fd-users-page');

			// The field opens on the saved number; its national part is what is retyped.
			await field.fill(`${phone.slice(3, -1)}7`);
			await dialog.getByRole('button', { name: 'Save number' }).click();

			await expect(dialog).toBeHidden();
			await expect(row.locator('[data-fd-whatsapp-number]')).toHaveText(`${phone.slice(0, -1)}7`);
		});
	});
});
