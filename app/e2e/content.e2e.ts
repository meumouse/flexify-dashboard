import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wp, wpSite } from './support/wp';

/**
 * What the content screens gained to match wp-admin: the revisions of a post, sticking a post from
 * the quick edit, emptying the trash, and the native single-item links landing in the panel.
 *
 * `content on` (site.php) creates a post with three saved versions and a post type of the specs' own
 * with one item in its trash — emptying a trash here never touches the site's real content.
 * `content on` (fixtures.php) turns the comments screen on and leaves a comment to edit.
 */

const ROOT = '#fd-posts-page';

type Content = { post: number; note: number; revision: number };
type PostInfo = { exists: boolean; content: string; status: string; sticky: boolean };

let content: Content;
let comment: number;

test.beforeAll(() => {
	// In this order: `content on` of fixtures.php starts by deleting every "E2E" post it finds.
	comment = wp<{ comment: number }>('content', 'on').comment;
	content = wpSite<Content>('content', 'on');
});

test.afterAll(() => {
	wpSite('content', 'off');
	wp('content', 'off');
});

const root = (page: Page) => page.locator(ROOT);
const row = (page: Page, title: string) => root(page).locator('tr, li').filter({ hasText: title }).filter({ visible: true }).first();
const postInfo = (id: number) => wpSite<PostInfo>('post', String(id));

async function openRowMenu(page: Page, title: string): Promise<void> {
	await root(page).getByRole('searchbox').fill(title);
	// The search is written a moment after typing stops, and the list it brings is drawn again. The
	// row was there before that (the list shows every post), so a menu opened too early closed under
	// the click that was meant for it.
	await expect(page).toHaveURL(/search=/);
	await expect(row(page, title)).toBeVisible();
	await row(page, title).getByRole('button', { name: `Actions for “${title}”` }).click();
}

test('the revisions of a post are compared, and one is restored', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'edit.php');
	await openRowMenu(page, 'E2E content revised');
	await page.getByRole('menuitem', { name: 'Revisions' }).click();

	await expect(page).toHaveURL(new RegExp(`#/revisions/${content.post}`));
	await expect(page.getByRole('heading', { name: /Revisions of/, level: 1 })).toBeVisible();

	const versions = page.getByTestId('revision-list').getByRole('button');

	await expect(versions).toHaveCount(2);
	// The newest version changed the content from the second to the third.
	await expect(page.getByTestId('revision-diff')).toContainText('Third version');
	await expect(page.getByTestId('revision-diff')).toContainText('Second version');

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);

	await versions.nth(1).click();
	await page.getByRole('button', { name: 'Restore this revision' }).click();
	await page.getByRole('button', { name: 'Restore', exact: true }).click();
	await expect(page.getByText('Revision restored')).toBeVisible();

	expect(postInfo(content.post).content).toBe('Second version');
	expect(errors).toEqual([]);
});

test("WordPress's own link to a revision lands on the revisions of its post", async ({ page }) => {
	await openAdmin(page, `revision.php?revision=${content.revision}`);

	await expect(page).toHaveURL(new RegExp(`edit\\.php#/revisions/${content.post}\\?revision=${content.revision}`));
	await expect(page.getByTestId('revision-list')).toBeVisible();
});

test('a post is stuck to the top from the quick edit', async ({ page }) => {
	await openAdmin(page, 'edit.php');
	await openRowMenu(page, 'E2E content revised');
	await page.getByRole('menuitem', { name: 'Quick edit' }).click();

	const dialog = page.getByRole('dialog');

	await dialog.getByRole('switch', { name: 'Stick to the top of the blog' }).click();
	await dialog.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('Item updated')).toBeVisible();

	expect(postInfo(content.post).sticky).toBe(true);
});

test('the trash of a post type is emptied', async ({ page }) => {
	await openAdmin(page, 'edit.php?post_type=fd_e2e_note');

	const trash = root(page).getByRole('tab', { name: /Trash/ });

	await trash.click();
	// Each step said apart, so that a failure names the one that did not happen.
	await expect(trash).toHaveAttribute('aria-selected', 'true');
	await expect(page).toHaveURL(/view=trash/);
	await expect(row(page, 'E2E content trashed note')).toBeVisible();

	await root(page).getByRole('button', { name: 'Empty trash' }).click();
	await page.getByRole('button', { name: 'Empty trash' }).last().click();
	await expect(page.getByText('Trash emptied')).toBeVisible();

	expect(postInfo(content.note).exists).toBe(false);
});

test("WordPress's own link to edit a comment lands on the comment", async ({ page }) => {
	await openAdmin(page, `comment.php?action=editcomment&c=${comment}`);

	await expect(page).toHaveURL(new RegExp(`edit-comments\\.php#/comment/${comment}`));
	await expect(page.locator('#fd-comments-page')).toBeVisible();
});
