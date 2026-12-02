import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wpSite } from './support/wp';

/**
 * Settings → General, Writing and Reading, drawn from the schema the PHP declares and saved through
 * the panel's route.
 *
 * `settings on` backs up the options these specs change and adds a field the way a plugin would;
 * `settings off` puts everything back.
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

test('General renders without errors, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'options-general.php');
	await expect(page.getByRole('heading', { name: 'General', level: 1 })).toBeVisible();
	await expect(setting(page, 'blogname').getByRole('textbox')).not.toHaveValue('');
	await expect(root(page).getByRole('link', { name: 'Reading' })).toHaveAttribute('href', /options-reading\.php$/);
	await expect(root(page).getByRole('button', { name: 'Save changes' })).toBeDisabled();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('a change to General is stored by WordPress', async ({ page }) => {
	await openAdmin(page, 'options-general.php');

	await setting(page, 'blogdescription').getByRole('textbox').fill('E2E tagline');
	await save(page);

	expect(stored('blogdescription')).toBe('E2E tagline');
	await expect(root(page).getByRole('button', { name: 'Save changes' })).toBeDisabled();
});

test('an e-mail WordPress refuses is reported under its field', async ({ page }) => {
	await openAdmin(page, 'options-general.php');

	await setting(page, 'new_admin_email').getByRole('textbox').fill('not-an-email');
	await root(page).getByRole('button', { name: 'Save changes' }).click();

	await expect(setting(page, 'new_admin_email')).toContainText('The e-mail address is not valid.');
});

test('what a plugin added to the native screen is named, with the way to it', async ({ page }) => {
	await openAdmin(page, 'options-general.php');

	const notice = page.getByTestId('plugin-fields');

	await expect(notice).toContainText('E2E plugin field');
	await notice.getByRole('link', { name: 'Open the classic screen' }).click();

	await expect(page).toHaveURL(/fd_classic=1/);
	await expect(page.locator(ROOT)).toHaveCount(0);
	await expect(page.locator('input[name="fd_e2e_field"]')).toBeAttached();
});

test('Reading stores numbers and the search engine request', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'options-reading.php');
	await expect(page.getByRole('heading', { name: 'Reading', level: 1 })).toBeVisible();

	await setting(page, 'posts_per_page').getByRole('spinbutton').fill('7');
	await setting(page, 'blog_public').getByRole('checkbox').check();
	await save(page);

	expect(Number(stored('posts_per_page'))).toBe(7);
	expect(String(stored('blog_public'))).toBe('0');

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('Writing renders, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'options-writing.php');
	await expect(page.getByRole('heading', { name: 'Writing', level: 1 })).toBeVisible();
	await expect(setting(page, 'default_category')).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});
