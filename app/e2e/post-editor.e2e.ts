import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wp, wpSite } from './support/wp';

/**
 * The editor of a blog post: "Add post" lands in it, a draft is written and saved, published, and
 * edited again from the native link; a post written with blocks stays with the WordPress editor.
 *
 * `content on` turns the posts list and the editor on and creates the E2E posts, one of them written
 * with blocks; `content off` deletes them (and whatever the tests wrote, which keeps the prefix).
 */

const ROOT = '#fd-posts-page';

type Content = { published: number; draft: number; blocks: number };
type PostInfo = { exists: boolean; content: string; status: string };

let content: Content;

test.beforeAll(() => {
	content = wp<Content>('content', 'on');
});

test.afterAll(() => {
	wp('content', 'off');
});

const root = (page: Page) => page.locator(ROOT);
const editor = (page: Page) => root(page).locator('[data-fd-component="post-editor"]');
const postInfo = (id: number) => wpSite<PostInfo>('post', String(id));
const idFromUrl = (page: Page) => Number(/#\/edit\/(\d+)/.exec(page.url())?.[1] ?? 0);

test('"Add post" opens the editor, which is accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	// The native address is where every "Add post" link of WordPress points.
	await openAdmin(page, 'post-new.php');

	await expect(page).toHaveURL(/edit\.php#\/new$/);
	await expect(page.getByRole('heading', { name: 'Add post', level: 1 })).toBeVisible();
	await expect(editor(page).getByRole('textbox', { name: 'Title', exact: true })).toBeVisible();
	await expect(editor(page).getByRole('textbox', { name: 'Content', exact: true })).toBeVisible();
	// The writing area can be dragged taller, like a textarea.
	await expect(editor(page).locator('.fd-richtext')).toHaveCSS('resize', 'vertical');

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('the list button opens the editor without loading a page', async ({ page }) => {
	await openAdmin(page, 'edit.php');
	await root(page).locator('a[href="#/new"]').click();

	await expect(page).toHaveURL(/edit\.php#\/new$/);
	await expect(page.getByRole('heading', { name: 'Add post', level: 1 })).toBeVisible();
});

test('a post is written, saved as a draft and then published', async ({ page }, info) => {
	const title = `E2E Written ${info.project.name}`;

	await openAdmin(page, 'edit.php#/new');
	await editor(page).getByRole('textbox', { name: 'Title', exact: true }).fill(title);
	await editor(page).getByRole('textbox', { name: 'Content', exact: true }).click();
	await page.keyboard.type('First paragraph.');
	await page.keyboard.press('Enter');
	await page.keyboard.type('Second paragraph.');
	await editor(page).getByRole('textbox', { name: 'Tags', exact: true }).fill('e2e-editor, E2E-Editor');

	await root(page).getByRole('button', { name: 'Save draft' }).click();

	await expect(page.getByText('Draft saved')).toBeVisible();
	await expect(page).toHaveURL(/#\/edit\/\d+$/);

	const id = idFromUrl(page);
	const draft = postInfo(id);

	expect(draft.status).toBe('draft');
	expect(draft.content).toContain('<p>First paragraph.</p>');
	expect(draft.content).toContain('<p>Second paragraph.</p>');
	// Plain HTML: the block editor opens it as one classic block.
	expect(draft.content).not.toContain('<!-- wp:');

	await root(page).getByRole('button', { name: 'Publish', exact: true }).click();

	await expect(page.getByText('Post published')).toBeVisible();
	await expect(root(page).getByRole('button', { name: 'Update' })).toBeVisible();
	expect(postInfo(id).status).toBe('publish');

	// What was saved is what a reload brings back, the tag (written twice, created once) included.
	await page.reload();
	await expect(editor(page).getByRole('textbox', { name: 'Title', exact: true })).toHaveValue(title);
	await expect(editor(page).getByRole('textbox', { name: 'Tags', exact: true })).toHaveValue('e2e-editor');
	await expect(editor(page).getByRole('textbox', { name: 'Content', exact: true })).toContainText('Second paragraph.');

	await expectNoHorizontalScroll(page);
});

test('an empty post is refused before it is sent', async ({ page }) => {
	await openAdmin(page, 'edit.php#/new');
	await root(page).getByRole('button', { name: 'Save draft' }).click();

	await expect(editor(page).getByText('Write a title or some content first.')).toBeVisible();
	await expect(page).toHaveURL(/#\/new$/);
});

test('the native edit link of a post without blocks lands in the editor', async ({ page }) => {
	await openAdmin(page, `post.php?post=${content.published}&action=edit`);

	await expect(page).toHaveURL(new RegExp(`edit\\.php#/edit/${content.published}$`));
	await expect(editor(page).getByRole('textbox', { name: 'Title', exact: true })).toHaveValue('E2E Published post');
	await expect(editor(page).getByRole('textbox', { name: 'Content', exact: true })).toContainText('E2E content.');
	await expect(root(page).getByRole('button', { name: 'Update' })).toBeVisible();
});

test('a post written with blocks stays with the WordPress editor', async ({ page }) => {
	// The native link is not redirected…
	await openAdmin(page, `post.php?post=${content.blocks}&action=edit`);
	await expect(page).toHaveURL(/post\.php\?post=\d+&action=edit$/);

	// …and the editor, asked for it by address, does not open it.
	await openAdmin(page, `edit.php#/edit/${content.blocks}`);
	await expect(root(page).getByText('This post was written with blocks')).toBeVisible();
	await expect(root(page).getByRole('link', { name: 'Open in the WordPress editor' })).toHaveAttribute('href', /post\.php\?post=\d+&action=edit&fd_classic=1/);
	expect(postInfo(content.blocks).content).toContain('<!-- wp:paragraph -->');
});

test('fd_classic keeps the WordPress editor', async ({ page }) => {
	await openAdmin(page, 'post-new.php?fd_classic=1');

	await expect(page).toHaveURL(/post-new\.php\?fd_classic=1/);
});
