import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';

/**
 * Tools → Available Tools, Import and Export. Reads only: the export file is downloaded, nothing on
 * the site changes, and no importer is installed.
 */

const ROOT = '#fd-tools-page';

test('Available Tools leads to the other tools', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'tools.php');
	await expect(page.getByRole('heading', { name: 'Available Tools', level: 1 })).toBeVisible();
	await expect(page.locator('[data-tool="export"]').getByRole('link', { name: 'Open' })).toHaveAttribute('href', /export\.php$/);

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('Export downloads the WordPress file for the content chosen', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'export.php');
	await expect(page.getByRole('heading', { name: 'Export', level: 1 })).toBeVisible();

	await page.locator(ROOT).getByRole('radio', { name: 'Pages' }).check();
	await expect(page.getByTestId('export-filters')).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);

	const link = page.getByTestId('export-download');

	await expect(link).toHaveAttribute('href', /download=true&content=pages&page_author=0&page_status=0/);

	// The file is core's own: fetch it the way the link would, and read what came.
	const response = await page.request.get((await link.getAttribute('href'))!);

	expect(response.status()).toBe(200);
	expect(response.headers()['content-disposition']).toMatch(/attachment; filename=.+\.xml/);
	expect(await response.text()).toContain('<wp:wxr_version>');
	expect(errors).toEqual([]);
});

test('Import lists the importers', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'import.php');
	await expect(page.getByRole('heading', { name: 'Import', level: 1 })).toBeVisible();
	await expect(page.getByTestId('importers').locator('[data-importer="wordpress"]')).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('the native screens stay one argument away', async ({ page }) => {
	await openAdmin(page, 'export.php?fd_classic=1');

	await expect(page.locator(ROOT)).toHaveCount(0);
	await expect(page.locator('#export-filters')).toBeAttached();
});
