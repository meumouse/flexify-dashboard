import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';

/**
 * The settings screen: grouped sections (a select below 1024px), search in the address, and a Save
 * bar that keeps a change across a reload. The global teardown restores the plugin options, and the
 * test puts back what it changed anyway.
 */

const ROOT = '#fd-settings-app';
const SCREEN = 'admin.php?page=flexify-dashboard-settings';

/** The switch of a harmless setting: whether fonts can be uploaded to the media library. */
const fontUploads = (page: Page) => page.locator(ROOT).getByRole('switch', { name: 'Enable Font Uploads' });

async function save(page: Page): Promise<void> {
	await page.locator(ROOT).getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByText('Settings saved').first()).toBeVisible();
	await expect(page.getByText('Unsaved changes')).toHaveCount(0);
}

test('the settings render without errors, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, SCREEN);
	await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
	await expect(page.locator(ROOT).getByText('Licence key')).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('a section is chosen from the side or the select, and stays in the address', async ({ page }) => {
	await openAdmin(page, SCREEN);

	const wide = (page.viewportSize()?.width ?? 0) >= 1024;

	if (wide) {
		await page.getByRole('navigation', { name: 'Settings sections' }).getByRole('link', { name: /Media/ }).click();
	} else {
		await page.getByRole('combobox', { name: 'Settings section' }).click();
		await page.getByRole('option', { name: /Media/ }).click();
	}

	await expect(page).toHaveURL(/#\/\?category=media/);
	await expect(fontUploads(page)).toBeVisible();
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
});

test('a search in the address finds a setting in any section', async ({ page }) => {
	await openAdmin(page, `${SCREEN}#/?search=font%20uploads`);

	await expect(fontUploads(page)).toBeVisible();
	await expect(page.locator(ROOT).getByText('Licence key')).toHaveCount(0);
});

test('a change is saved and kept after a reload, then put back', async ({ page }) => {
	await openAdmin(page, `${SCREEN}#/?category=media`);

	const before = (await fontUploads(page).getAttribute('aria-checked')) === 'true';

	await fontUploads(page).click();
	await expect(page.getByText('Unsaved changes')).toBeVisible();
	await expectNoHorizontalScroll(page);
	await save(page);

	await page.reload();
	await expect(fontUploads(page)).toHaveAttribute('aria-checked', String(!before));

	await fontUploads(page).click();
	await save(page);
	await expect(fontUploads(page)).toHaveAttribute('aria-checked', String(before));
});

test('discarding goes back to what is stored', async ({ page }) => {
	await openAdmin(page, `${SCREEN}#/?category=media`);

	const before = await fontUploads(page).getAttribute('aria-checked');

	await fontUploads(page).click();
	await page.getByRole('button', { name: 'Discard' }).click();

	await expect(page.getByText('Unsaved changes')).toHaveCount(0);
	await expect(fontUploads(page)).toHaveAttribute('aria-checked', before ?? 'false');
});
