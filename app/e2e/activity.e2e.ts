import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wp } from './support/wp';

/**
 * The activity log: the entries with the filters the log offers, an entry stacked on top of the list
 * with what changed, and a filter kept in the address.
 */

const ROOT = '#fd-activity-log-page';
const PAGE = 'admin.php?page=flexify-dashboard-activity-log';

test.beforeAll(() => {
	wp('admin', 'on');
});

test.afterAll(() => {
	wp('admin', 'off');
});

test('the activity log renders its entries, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, PAGE);
	await expect(page.getByRole('heading', { name: 'Activity log', level: 1 })).toBeVisible();
	await expect(page.getByRole('link', { name: /E2E activity entry/ })).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('an entry shows what changed, and back returns to the log', async ({ page }) => {
	await openAdmin(page, PAGE);
	await page.getByRole('link', { name: /E2E activity entry/ }).click();

	await expect(page).toHaveURL(/#\/entry\/\d+/);
	await expect(page.getByRole('heading', { name: 'What changed' })).toBeVisible();
	await expect(page.getByText('E2E before')).toBeVisible();
	await expect(page.getByText('E2E after')).toBeVisible();
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);

	await page.goBack();
	await expect(page.getByRole('heading', { name: 'Activity log', level: 1 })).toBeVisible();
});

test('a filter travels in the address and can be removed', async ({ page }) => {
	await openAdmin(page, `${PAGE}#/?object_type=e2e`);

	await expect(page.getByRole('link', { name: /E2E activity entry/ })).toBeVisible();
	await page.getByRole('button', { name: /Type: e2e/ }).click();
	await expect(page).not.toHaveURL(/object_type=/);
});
