import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wp } from './support/wp';

/**
 * The comments screen: the list with its status counts, approving and unapproving a comment from its
 * row, and replying from the comment's own page.
 *
 * `content on` turns the plugin's comments screen on and leaves an E2E comment awaiting moderation on
 * an E2E post; `content off` deletes both (the reply goes with the post) and puts the settings back.
 */

const ROOT = '#fd-comments-page';

type Content = { comment: number };

let content: Content;

test.beforeAll(() => {
	content = wp<Content>('content', 'on');
});

test.afterAll(() => {
	wp('content', 'off');
});

const root = (page: Page) => page.locator(ROOT);

/** The row (wide screens) or card (phones) of the E2E comment, whichever is shown. */
const row = (page: Page) => root(page).locator('tr, li').filter({ hasText: 'E2E pending comment' }).filter({ visible: true }).first();

test('the list renders without errors, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'edit-comments.php');
	await expect(page.getByRole('heading', { name: 'Comments', level: 1 })).toBeVisible();
	await expect(row(page)).toBeVisible();
	await expect(root(page).getByRole('tab', { name: /^Pending \(\d+\)$/ })).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('a comment is approved and unapproved from its row', async ({ page }) => {
	await openAdmin(page, 'edit-comments.php');

	const actions = () => row(page).getByRole('button', { name: 'Actions for the comment by E2E Visitor' });

	await actions().click();
	await page.getByRole('menuitem', { name: 'Approve' }).click();
	await expect(page.getByText('Comment approved')).toBeVisible();
	await expect(row(page).getByText('Approved', { exact: true })).toBeVisible();

	// The approved tab has it now.
	await root(page).getByRole('tab', { name: /^Approved/ }).click();
	await expect(page).toHaveURL(/status=approved/);
	await expect(row(page)).toBeVisible();

	await actions().click();
	await page.getByRole('menuitem', { name: 'Unapprove' }).click();
	await expect(page.getByText('Comment unapproved')).toBeVisible();

	await root(page).getByRole('tab', { name: /^Pending/ }).click();
	await expect(row(page).getByText('Pending', { exact: true })).toBeVisible();
});

test('a reply is sent from the comment, and back returns to the list', async ({ page }) => {
	await openAdmin(page, 'edit-comments.php#/?status=hold');
	await row(page).getByRole('link', { name: /E2E Visitor/ }).click();

	await expect(page).toHaveURL(new RegExp(`#/comment/${content.comment}`));
	await expect(page.getByRole('heading', { name: 'E2E Visitor', level: 1 })).toBeVisible();

	await root(page).getByRole('textbox', { name: 'Your reply' }).fill('E2E reply from the panel');
	await root(page).getByRole('button', { name: 'Send reply' }).click();
	await expect(page.getByText('Reply sent')).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);

	await page.goBack();
	await expect(page).toHaveURL(/status=hold/);
	await root(page).getByRole('tab', { name: /^All/ }).click();
	await expect(root(page).getByText('E2E reply from the panel').filter({ visible: true }).first()).toBeVisible();
});
