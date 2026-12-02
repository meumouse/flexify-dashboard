import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wpSite } from './support/wp';

/**
 * The theme and plugin file editors. A comment is added to the stylesheet of a theme that is not in
 * use, checked on disk, and taken out again; `file-clean` removes it if a spec died in between.
 */

const ROOT = '#fd-file-editor-page';
const MARK = '/* fd-e2e-file-editor */';

let theme = '';

test.beforeAll(() => {
	const active = String(wpSite<{ value: string }>('option', 'stylesheet').value);

	theme = active === 'twentytwentythree' ? 'twentytwentyfour' : 'twentytwentythree';
});

test.afterAll(() => {
	wpSite('file-clean', theme);
});

const onDisk = () => wpSite<{ marked: boolean }>('file-clean', theme, 'check').marked;

test('a file of a theme is changed, saved, and put back', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, `theme-editor.php?theme=${theme}&file=style.css`);
	await expect(page.getByRole('heading', { name: 'Theme file editor', level: 1 })).toBeVisible();
	await expect(page.getByTestId('editor-warning')).toBeVisible();

	const editor = page.getByTestId('editor').getByRole('textbox');

	await expect(editor).toHaveValue(/Theme Name/);

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);

	const before = await editor.inputValue();

	await editor.fill(`${before}\n${MARK}\n`);
	await page.getByRole('button', { name: 'Update file' }).click();
	await expect(page.getByText('File saved')).toBeVisible();
	expect(onDisk()).toBe(true);

	// On a narrow screen the toast sits over the button it reports on, and stays while the pointer is on it.
	await page.getByRole('region', { name: 'Notifications' }).getByRole('button', { name: 'Close' }).click();

	await editor.fill(before);
	await page.getByRole('button', { name: 'Update file' }).click();
	await expect(page.getByText('File saved')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Update file' })).toBeDisabled();
	expect(onDisk()).toBe(false);

	expect(errors).toEqual([]);
});

test('the plugin editor lists the files of a plugin', async ({ page }) => {
	await openAdmin(page, 'plugin-editor.php?plugin=flexify-dashboard/flexify-dashboard.php');
	await expect(page.getByRole('heading', { name: 'Plugin file editor', level: 1 })).toBeVisible();
	await expect(page.getByTestId('editor').getByRole('textbox')).toHaveValue(/Plugin Name/);

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
});

test('the native editor stays one argument away', async ({ page }) => {
	await openAdmin(page, 'theme-editor.php?fd_classic=1');

	await expect(page.locator(ROOT)).toHaveCount(0);
	await expect(page.locator('#template, #file-editor-warning, #wpbody-content .wrap').first()).toBeAttached();
});
