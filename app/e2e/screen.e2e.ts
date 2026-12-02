import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wp } from './support/wp';

/**
 * What every replaced wp-admin screen shares: the way back to the native screen (`fd_classic=1`) and
 * the contextual help WordPress registered for it, both reached from the user menu.
 *
 * `content on` turns the plugin's comments screen on, which is off by default.
 */

test.beforeAll(() => {
	wp('content', 'on');
});

test.afterAll(() => {
	wp('content', 'off');
});

const openUserMenu = (page: Page) => page.getByRole('button', { name: /user menu$/ }).click();

test('the user menu leads to the native screen, which is left alone', async ({ page }) => {
	await openAdmin(page, 'edit-comments.php');
	await expect(page.locator('#fd-comments-page')).toBeVisible();

	await openUserMenu(page);

	const classic = page.getByRole('menuitem', { name: 'Open the classic screen' });

	await expect(classic).toHaveAttribute('href', /edit-comments\.php\?fd_classic=1/);
	await classic.click();

	await expect(page).toHaveURL(/fd_classic=1/);
	await expect(page.locator('#fd-comments-page')).toHaveCount(0);
	await expect(page.locator('#comments-form')).toBeAttached();
});

for (const path of ['index.php', 'edit.php', 'edit-comments.php']) {
	test(`${path} stays native with fd_classic`, async ({ page }) => {
		await openAdmin(page, `${path}?fd_classic=1`);

		await expect(page.locator('#fd-dashboard-page, #fd-posts-page, #fd-comments-page')).toHaveCount(0);
		await expect(page.locator('#wpbody-content .wrap').first()).toBeAttached();
	});
}

test('the help of the native screen opens from the user menu', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'edit-comments.php');
	await openUserMenu(page);
	await page.getByRole('menuitem', { name: 'Help for this screen' }).click();

	const help = page.getByTestId('screen-help');

	await expect(help.getByRole('tab', { name: 'Overview' })).toBeVisible();
	await expect(help.getByText(/manage comments/i).first()).toBeVisible();

	await help.getByRole('tab', { name: 'Moderating Comments' }).click();
	await expect(help.getByText(/spam/i).first()).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, '[data-testid="screen-help"]');
	expect(errors).toEqual([]);
});
