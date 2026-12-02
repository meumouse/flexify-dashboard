import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wpSite } from './support/wp';

/**
 * Tools → Export Personal Data and Erase Personal Data, for an address nobody on the site has, so
 * nothing real is exported or erased. `privacy off` deletes the requests of that address.
 */

const ROOT = '#fd-privacy-page';
const EMAIL = 'fd-privacy-e2e@example.test';

test.beforeAll(() => {
	wpSite('privacy', 'off');
});

test.afterAll(() => {
	wpSite('privacy', 'off');
});

const root = (page: Page) => page.locator(ROOT);
const row = (page: Page) => root(page).locator('tr, li').filter({ hasText: EMAIL }).filter({ visible: true }).first();

async function addRequest(page: Page): Promise<void> {
	const form = page.getByTestId('privacy-add');

	await form.getByLabel('Username or e-mail address').fill(EMAIL);
	// Taken as confirmed: the specs cannot follow a link in an e-mail.
	await form.getByRole('checkbox', { name: 'Send a confirmation e-mail' }).uncheck();
	await form.getByRole('button', { name: 'Add request' }).click();
	await expect(page.getByText('Request added')).toBeVisible();
	await expect(row(page)).toBeVisible();
}

test('an export request is added, its file downloaded, and the request deleted', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'export-personal-data.php');
	await expect(page.getByRole('heading', { name: 'Export personal data', level: 1 })).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);

	await addRequest(page);

	const download = page.waitForEvent('download');

	await row(page).getByRole('button', { name: 'Download personal data' }).click();
	expect((await download).suggestedFilename()).toMatch(/\.zip$/);

	await row(page).getByRole('button', { name: `Actions for the request of ${EMAIL}` }).click();
	await page.getByRole('menuitem', { name: 'Delete the request' }).click();
	await page.getByRole('button', { name: 'Delete', exact: true }).click();
	await expect(page.getByText('Request deleted')).toBeVisible();
	await expect(row(page)).toHaveCount(0);

	expect(errors).toEqual([]);
});

test('an erasure request is run after a confirmation, and ends completed', async ({ page }) => {
	await openAdmin(page, 'erase-personal-data.php');
	await expect(page.getByRole('heading', { name: 'Erase personal data', level: 1 })).toBeVisible();

	await addRequest(page);

	await row(page).getByRole('button', { name: 'Erase personal data' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Erase personal data' }).click();
	await expect(page.getByText(/No personal data was found|Personal data erased|Some data was kept/)).toBeVisible();
	await expect(row(page).getByText('Completed')).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
});

test('a name nobody has is refused under the field', async ({ page }) => {
	await openAdmin(page, 'export-personal-data.php');

	const form = page.getByTestId('privacy-add');

	await form.getByLabel('Username or e-mail address').fill('fd-nobody-with-this-name');
	await form.getByRole('button', { name: 'Add request' }).click();

	await expect(form.getByText('No one has this e-mail address or username.')).toBeVisible();
});

test('the native screens stay one argument away', async ({ page }) => {
	await openAdmin(page, 'export-personal-data.php?fd_classic=1');

	await expect(page.locator(ROOT)).toHaveCount(0);
	await expect(page.locator('#privacy-export-requests-form, form.search-form, .privacy-settings-body, #wpbody-content .wrap').first()).toBeAttached();
});
