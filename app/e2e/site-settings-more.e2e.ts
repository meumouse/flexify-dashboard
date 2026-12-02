import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wpSite } from './support/wp';

/**
 * Settings → Discussion, Media, Permalinks and Privacy.
 *
 * `settings on` backs up the options these specs change; `settings off` puts them back, rebuilds the
 * rewrite rules and deletes the privacy page the specs created.
 */

const ROOT = '#fd-site-settings-page';

test.beforeAll(() => {
	wpSite('settings', 'on');
});

test.afterAll(() => {
	wpSite('settings', 'off');
});

const root = (page: Page) => page.locator(ROOT);
const setting = (page: Page, id: string) => root(page).locator(`[data-setting="${id}"]`);
const stored = (name: string) => wpSite<{ value: unknown }>('option', name).value;

async function save(page: Page): Promise<void> {
	await root(page).getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('Settings saved')).toBeVisible();
}

async function expectSound(page: Page, errors: string[]): Promise<void> {
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
}

test('Discussion shows a dependent field only while its switch is on, and stores both', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'options-discussion.php');
	await expect(page.getByRole('heading', { name: 'Discussion', level: 1 })).toBeVisible();

	const threaded = setting(page, 'thread_comments').getByRole('checkbox');

	await threaded.uncheck();
	await expect(setting(page, 'thread_comments_depth')).toHaveCount(0);
	await threaded.check();
	await expect(setting(page, 'thread_comments_depth')).toBeVisible();

	await setting(page, 'default_comment_status').getByRole('checkbox').uncheck();
	await save(page);

	expect(String(stored('thread_comments'))).toBe('1');
	expect(stored('default_comment_status')).toBe('closed');

	// The default avatars come with their pictures.
	await expect(setting(page, 'avatar_default').locator('img').first()).toBeVisible();

	await expectSound(page, errors);
});

test('Media stores an image size', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'options-media.php');
	await expect(page.getByRole('heading', { name: 'Media', level: 1 })).toBeVisible();

	await setting(page, 'thumbnail_size_w').getByRole('spinbutton').fill('120');
	await save(page);

	expect(Number(stored('thumbnail_size_w'))).toBe(120);
	await expectSound(page, errors);
});

test('Permalinks asks before changing the structure, and the new addresses work', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'options-permalink.php');
	await expect(page.getByRole('heading', { name: 'Permalinks', level: 1 })).toBeVisible();

	// A custom structure, built from the tags.
	const structure = setting(page, 'permalink_structure');

	await structure.getByRole('combobox').click();
	await page.getByRole('option', { name: 'Custom' }).click();
	await structure.getByRole('textbox', { name: 'Custom value' }).fill('/e2e');
	await page.getByTestId('preset-tags').getByRole('button', { name: '%postname%' }).click();
	await expect(structure.getByRole('textbox', { name: 'Custom value' })).toHaveValue('/e2e/%postname%/');

	await root(page).getByRole('button', { name: 'Save changes' }).click();
	await page.getByRole('button', { name: 'Save anyway' }).click();
	await expect(page.getByText('Settings saved')).toBeVisible();

	expect(stored('permalink_structure')).toBe('/e2e/%postname%/');

	const url = wpSite<{ url: string }>('post-url').url;

	if (url) {
		expect(url).toContain('/e2e/');
		expect((await page.request.get(url)).status()).toBe(200);
	}

	await expectSound(page, errors);
});

test('Privacy creates the policy page from the template and links to it', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'options-privacy.php');
	await expect(page.getByRole('heading', { name: 'Privacy', level: 1 })).toBeVisible();

	const panel = page.getByTestId('privacy-page');

	await panel.getByRole('button', { name: 'Create a new page' }).click();
	await expect(page.getByText('Privacy policy page created as a draft')).toBeVisible();
	await expect(panel.getByRole('link', { name: 'Edit page' })).toHaveAttribute('href', /post\.php\?post=\d+/);
	await expect(panel.getByText('Not published')).toBeVisible();

	expect(Number(stored('wp_page_for_privacy_policy'))).toBeGreaterThan(0);

	// WordPress suggests a text of its own, so the guide is never empty.
	await expect(page.getByTestId('privacy-guide').getByRole('button').first()).toBeVisible();

	await expectSound(page, errors);
});

test('the policy guide page opens the privacy screen', async ({ page }) => {
	await openAdmin(page, 'privacy-policy-guide.php');

	await expect(page.getByRole('heading', { name: 'Privacy', level: 1 })).toBeVisible();
	await expect(page.getByTestId('privacy-guide')).toBeVisible();
});
