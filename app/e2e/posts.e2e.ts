import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wp } from './support/wp';

/**
 * The posts screen: the list the site's plugins shaped, its views and search in the address, a quick
 * edit that saves, and the editorial calendar with a scheduled post on its day.
 *
 * `content on` turns the plugin's posts list on and creates E2E posts (published, draft, scheduled);
 * `content off` deletes them and puts the settings back.
 */

const ROOT = '#fd-posts-page';

type Content = { published: number; draft: number; scheduled: number; day: string };

let content: Content;

test.beforeAll(() => {
	content = wp<Content>('content', 'on');
});

test.afterAll(() => {
	wp('content', 'off');
});

test.beforeEach(async ({ page }) => {
	// Every test starts on the list layout, whatever the previous one chose.
	await page.addInitScript(() => localStorage.removeItem('flexify-dashboard-posts-view-mode'));
});

const root = (page: Page) => page.locator(ROOT);

test('the list renders without errors, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'edit.php');
	await expect(page.getByRole('heading', { name: 'Posts', level: 1 })).toBeVisible();
	await expect(root(page).getByRole('link', { name: 'E2E Published post' })).toBeVisible();
	await expect(root(page).getByRole('tablist', { name: 'Views' })).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('search narrows the list and stays in the address', async ({ page }) => {
	await openAdmin(page, 'edit.php');
	await expect(root(page).getByRole('link', { name: 'E2E Published post' })).toBeVisible();

	await root(page).getByRole('searchbox').fill('E2E Scheduled');

	await expect(page).toHaveURL(/search=E2E/);
	await expect(root(page).getByRole('link', { name: 'E2E Scheduled post' })).toBeVisible();
	await expect(root(page).getByRole('link', { name: 'E2E Published post' })).toHaveCount(0);
});

test('a view tab narrows the list to its status', async ({ page }) => {
	await openAdmin(page, 'edit.php');
	await root(page).getByRole('tab', { name: /^Drafts?\b/ }).click();

	await expect(page).toHaveURL(/view=draft/);
	await expect(root(page).getByRole('link', { name: 'E2E Draft post' })).toBeVisible();
	await expect(root(page).getByRole('link', { name: 'E2E Published post' })).toHaveCount(0);
});

test('a quick edit saves the title', async ({ page }) => {
	await openAdmin(page, 'edit.php#/?view=draft');
	await root(page).getByRole('button', { name: 'Actions for “E2E Draft post”' }).click();
	await page.getByRole('menuitem', { name: 'Quick edit' }).click();

	const dialog = page.getByRole('dialog', { name: 'Quick edit' });
	const title = dialog.getByRole('textbox', { name: 'Title' });

	await expect(title).toHaveValue('E2E Draft post');
	await title.fill('E2E Draft renamed');
	await dialog.getByRole('button', { name: 'Save changes' }).click();

	await expect(dialog).toBeHidden();
	await expect(root(page).getByRole('link', { name: 'E2E Draft renamed' })).toBeVisible();

	// The change is on the server, not only on screen.
	await page.reload();
	await expect(root(page).getByRole('link', { name: 'E2E Draft renamed' })).toBeVisible();
});

test('the calendar shows the scheduled post on its day', async ({ page }) => {
	await openAdmin(page, 'edit.php');
	await page.getByRole('radio', { name: 'Calendar' }).click();

	const calendar = root(page).locator('[data-fd-component="posts-calendar"]');
	const [year, month] = content.day.split('-').map(Number);
	const now = new Date();

	await expect(calendar).toBeVisible();

	// Two days ahead can be next month.
	if (year * 12 + month > now.getFullYear() * 12 + now.getMonth() + 1) {
		await calendar.getByRole('button', { name: 'Next month' }).click();
	}

	const chip = calendar.getByRole('link', { name: 'E2E Scheduled post' });

	await expect(chip).toBeVisible();

	// On wider screens the post sits in the cell of its day.
	if ((page.viewportSize()?.width ?? 0) >= 768) {
		await expect(calendar.locator(`[data-day="${content.day}"]`).getByRole('link', { name: 'E2E Scheduled post' })).toBeVisible();
	}

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
});
