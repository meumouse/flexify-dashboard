import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll } from './support/page';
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
