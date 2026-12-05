import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wpSite } from './support/wp';

/**
 * The theme and plugin file editors. A comment is added to the stylesheet of the specs' own theme
 * (`theme on`, installed beside the site's and removed after), checked on disk, and taken out again;
 * `file-clean` removes it if a spec died in between.
 */

const ROOT = '#fd-file-editor-page';
const MARK = '/* fd-e2e-file-editor */';

let theme = '';

test.beforeAll(() => {
	theme = wpSite<{ theme: string }>('theme', 'on').theme;
});

test.afterAll(() => {
	wpSite('file-clean', theme);
	wpSite('theme', 'off');
});

const onDisk = () => wpSite<{ marked: boolean }>('file-clean', theme, 'check').marked;

test('a file of a theme is changed, saved, and put back', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, `theme-editor.php?theme=${theme}&file=style.css`);
	await expect(page.getByRole('heading', { name: 'Theme file editor', level: 1 })).toBeVisible();
	await expect(page.getByTestId('editor-warning')).toBeVisible();

	const editor = page.getByTestId('editor').getByRole('textbox');

	// CodeMirror's writing area, not the textarea that holds the place while the library loads.
	await expect(editor).toHaveClass(/cm-content/);
	await expect(editor).toContainText('Theme Name');
	// A stylesheet is coloured as one: its header is a comment token.
	await expect(editor.locator('.cm-line span').first()).toHaveCSS('font-style', 'italic');

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);

	// Inserted as text, at the end: typed key by key, the Enter could pick a suggestion of the editor.
	await editor.click();
	await page.keyboard.press('ControlOrMeta+End');
	await page.keyboard.insertText(`\n${MARK}\n`);
	await page.getByRole('button', { name: 'Update file' }).click();
	await expect(page.getByText('File saved')).toBeVisible();

	// On a narrow screen the toast sits over the button it reports on, and stays while the pointer is on it.
	// Closed before the disk is read: that takes a WP-CLI call, long enough for the toast to leave by itself.
	await page.getByRole('region', { name: 'Notifications' }).getByRole('button', { name: 'Close' }).click();
	expect(onDisk()).toBe(true);

	await editor.click();
	await page.keyboard.press('ControlOrMeta+End');

	for (let index = 0; index < MARK.length + 2; index++) {
		await page.keyboard.press('Backspace');
	}

	await page.getByRole('button', { name: 'Update file' }).click();
	await expect(page.getByText('File saved')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Update file' })).toBeDisabled();
	expect(onDisk()).toBe(false);

	expect(errors).toEqual([]);
});

test('the plugin editor lists the files of a plugin', async ({ page }) => {
	await openAdmin(page, 'plugin-editor.php?plugin=flexify-dashboard/flexify-dashboard.php');
	await expect(page.getByRole('heading', { name: 'Plugin file editor', level: 1 })).toBeVisible();
	await expect(page.getByTestId('editor').locator('.cm-content')).toContainText('Plugin Name');
	// The file the screen opened by itself is named in the address, so a reload comes back to it.
	await expect(page).toHaveURL(/[?&]file=flexify-dashboard%2Fflexify-dashboard\.php/);

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
});

test('the native editor stays one argument away', async ({ page }) => {
	await openAdmin(page, 'theme-editor.php?fd_classic=1');

	await expect(page.locator(ROOT)).toHaveCount(0);
	await expect(page.locator('#template, #file-editor-warning, #wpbody-content .wrap').first()).toBeAttached();
});
