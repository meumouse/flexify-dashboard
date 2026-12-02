import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wp } from './support/wp';

/**
 * The admin notices screen: the list, and a notice written in the rich text editor, saved, found in the
 * list and deleted.
 */

const ROOT = '#flexify-dashboard-admin-notices-app';
const PAGE = 'admin.php?page=flexify-dashboard-admin-notices';

test.beforeAll(() => {
	wp('admin', 'on');
});

test.afterAll(() => {
	wp('admin', 'off');
});

test('the notices screen renders, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, PAGE);
	await expect(page.getByRole('heading', { name: 'Admin notices', level: 1 })).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('a notice is written, saved, listed and deleted', async ({ page }) => {
	await openAdmin(page, PAGE);
	await page.getByRole('link', { name: 'Add notice' }).first().click();

	await expect(page).toHaveURL(/#\/notice\/new/);
	await page.getByLabel('Title').fill('E2E Notice');
	await page.getByRole('textbox', { name: 'Message' }).fill('The E2E message.');
	await page.getByRole('radio', { name: 'Warning' }).check();
	await expect(page.getByRole('heading', { name: 'How it will look' })).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);

	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('Notice created')).toBeVisible();
	await expect(page).toHaveURL(/#\/notice\/\d+/);

	await openAdmin(page, PAGE);
	await expect(page.getByRole('link', { name: /E2E Notice/ })).toBeVisible();
	await page.getByRole('link', { name: /E2E Notice/ }).click();

	await page.getByRole('button', { name: 'Delete' }).click();
	await page.getByRole('dialog', { name: 'Delete this notice?' }).getByRole('button', { name: 'Delete' }).click();

	await expect(page.getByRole('heading', { name: 'Admin notices', level: 1 })).toBeVisible();
	await expect(page.getByRole('link', { name: /E2E Notice/ })).toHaveCount(0);
});
