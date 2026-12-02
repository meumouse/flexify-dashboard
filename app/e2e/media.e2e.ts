import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wp } from './support/wp';

/**
 * The media screen: the library grid, its search, a file's details with the alternative text saved,
 * back to the library as it was left, an upload through the file input, and the image editor.
 *
 * `content on` turns the plugin's media screen on and puts an E2E image in the library; `content off`
 * deletes it (and what the upload test sent) and puts the settings back.
 */

const ROOT = '#fd-media-page';

type Content = { image: number };

let content: Content;

test.beforeAll(() => {
	content = wp<Content>('content', 'on');
});

test.afterAll(() => {
	wp('content', 'off');
});

const root = (page: Page) => page.locator(ROOT);

/** A file of the library, as a tile or a row. */
const fileLink = (page: Page, name: string | RegExp) => root(page).getByRole('link', { name });

test('the library renders without errors, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'upload.php');
	await expect(page.getByRole('heading', { name: 'Media', level: 1 })).toBeVisible();
	await expect(root(page).locator('[data-fd-component="media-grid"]')).toBeVisible();
	await expect(fileLink(page, /E2E Image/)).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('search narrows the library', async ({ page }) => {
	await openAdmin(page, 'upload.php');
	await root(page).getByRole('searchbox', { name: 'Search the library' }).fill('E2E Image');

	await expect(page).toHaveURL(/search=E2E/);
	await expect(fileLink(page, /E2E Image/)).toBeVisible();
});

test('the alternative text of a file is saved, and back returns to the library as it was', async ({ page }) => {
	await openAdmin(page, 'upload.php#/?search=E2E%20Image');
	await fileLink(page, /E2E Image/).click();

	await expect(page).toHaveURL(new RegExp(`#/file/${content.image}`));
	await expect(page.getByRole('heading', { name: 'E2E Image', level: 1 })).toBeVisible();

	const alt = root(page).getByRole('textbox', { name: 'Alternative text' });

	await alt.fill('E2E blue and green stripes');
	await root(page).getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('File updated')).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);

	await page.reload();
	await expect(root(page).getByRole('textbox', { name: 'Alternative text' })).toHaveValue('E2E blue and green stripes');

	await page.goBack();
	await expect(page).toHaveURL(/search=E2E/);
	await expect(root(page).getByRole('searchbox', { name: 'Search the library' })).toHaveValue('E2E Image');
});

test('a file chosen in the file input is uploaded to the library', async ({ page }) => {
	await openAdmin(page, 'upload.php');
	await expect(fileLink(page, /E2E Image/)).toBeVisible();

	// A one-pixel PNG.
	const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

	await root(page).locator('[data-fd-component="file-upload"] input[type="file"]').first().setInputFiles({ name: 'e2e-upload.png', mimeType: 'image/png', buffer: png });

	await expect(page.getByText('Files uploaded')).toBeVisible();
	await expect(fileLink(page, /e2e-upload/)).toBeVisible();
});

test('the image editor opens on an image and a change enables saving', async ({ page }) => {
	await openAdmin(page, `upload.php#/file/${content.image}/edit`);

	const editor = root(page).locator('[data-fd-component="image-editor"]');

	await expect(editor).toBeVisible();
	await expect(editor.getByRole('img', { name: 'Preview of the edited image' })).toBeVisible();
	await expect(editor.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();

	await editor.getByRole('button', { name: 'Rotate right' }).click();
	await expect(editor.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();

	await expectNoHorizontalScroll(page);
});
