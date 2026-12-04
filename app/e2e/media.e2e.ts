import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wp } from './support/wp';

/**
 * The media screen: the library grid, its search, a file's details with the alternative text saved,
 * back to the library as it was left, an upload through the upload dialog, and the image editor.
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

/**
 * Sends one file through the upload dialog: opened with the button of the screen, the file picked in
 * its drop zone, sent on request and followed on its row until the server has stored it.
 */
async function uploadFile(page: Page, file: { name: string; mimeType: string; buffer: Buffer }): Promise<void> {
	await root(page).getByRole('button', { name: 'Upload', exact: true }).click();

	const dialog = page.getByRole('dialog', { name: 'Upload files' });
	const row = dialog.locator('[data-fd-upload-row]');

	// What may be uploaded is listed before anything is picked.
	await expect(dialog.locator('[data-fd-allowed-files]')).toContainText('png');

	await dialog.locator('[data-fd-component="file-upload"] input[type="file"]').setInputFiles(file);
	await expect(row).toHaveAttribute('data-fd-phase', 'ready');
	await expect(row).toContainText(file.name);

	await dialog.getByRole('button', { name: 'Upload', exact: true }).click();
	await expect(row).toHaveAttribute('data-fd-phase', 'done');
	await expect(page.getByText('Files uploaded')).toBeVisible();

	await expectAccessible(page, '[data-fd-component="modal"][open]');
	await expectNoHorizontalScroll(page);

	await dialog.getByRole('button', { name: 'Done' }).click();
	await expect(dialog).toBeHidden();
}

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

test('a file picked in the upload dialog is uploaded to the library', async ({ page }) => {
	await openAdmin(page, 'upload.php');
	await expect(fileLink(page, /E2E Image/)).toBeVisible();

	// A one-pixel PNG.
	const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

	await uploadFile(page, { name: 'e2e-upload.png', mimeType: 'image/png', buffer: png });
	await expect(fileLink(page, /e2e-upload/)).toBeVisible();
});

test('with conversion on, a JPG uploaded to the library is stored as WebP', async ({ page }) => {
	await openAdmin(page, 'admin.php?page=flexify-dashboard-settings#/?category=media');

	const settings = page.locator('#fd-settings-app');

	await settings.getByRole('combobox', { name: 'Convert Uploaded Images' }).click();
	await page.getByRole('option', { name: 'WebP' }).click();
	await settings.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByText('Settings saved').first()).toBeVisible();

	await openAdmin(page, 'upload.php');
	await expect(fileLink(page, /E2E Image/)).toBeVisible();

	// A photo-like JPEG drawn by the browser: noise compresses badly, so WebP comes out smaller and
	// the server keeps the converted file.
	const jpeg = await page.evaluate(() => {
		const canvas = document.createElement('canvas');
		const context = canvas.getContext('2d')!;

		canvas.width = 320;
		canvas.height = 240;

		for (let x = 0; x < 320; x += 4) {
			for (let y = 0; y < 240; y += 4) {
				context.fillStyle = `hsl(${(x * 7 + y * 13) % 360} 70% ${30 + ((x * y) % 40)}%)`;
				context.fillRect(x, y, 4, 4);
			}
		}

		return canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
	});

	await uploadFile(page, { name: 'e2e-convert.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpeg, 'base64') });

	await fileLink(page, /e2e-convert/).click();
	await expect(root(page).getByText('image/webp')).toBeVisible();
	await expect(root(page).getByText(/^e2e-convert(-\d+)?\.webp$/)).toBeVisible();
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
