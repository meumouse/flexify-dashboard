import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wp, wpAcf, wpSite } from './support/wp';

/**
 * The Advanced Custom Fields integration (`Integrations\ACF`).
 *
 * The specs do not install the plugin: on a site without it the fixture answers
 * `available: false` and everything here is skipped. With it, `data on` imports the field groups,
 * the post type and the taxonomy of `support/acf-groups.php` and creates the objects the specs
 * edit; `data off` deletes all of it.
 */

type Data = { available: boolean; member: number; editor: number; category: number; lead: number; comment: number; file: number; menu: number; menu_item: number; post_type: string; taxonomy: string };

let data: Data;

test.beforeAll(() => {
	// The users screen is the panel's only with the setting on; the posts list and the post editor
	// with `content on`, which goes first: it clears the E2E posts, the fixture's included.
	wp('admin', 'on');
	wp('content', 'on');
	data = wpAcf<Data>('data', 'on');
});

test.afterAll(() => {
	wpAcf('data', 'off');
	wp('content', 'off');
	wp('admin', 'off');
});

/**
 * The errors a page logged, without the browser's own line for a 422: a value ACF refuses answers
 * 422 on purpose, and the specs assert on the message the screen shows for it.
 */
const unexpected = (errors: string[]) =>
	errors.filter(
		(error) =>
			!error.includes('status of 422') &&
			// Logged by the scripts of the native editor, which one spec visits on purpose.
			!error.includes('unload is not allowed'),
	);

/** Open an address that only differs from the current one by its hash: a fresh load, not a jump inside the page. */
async function reopen(page: Page, path: string): Promise<void> {
	await page.goto('about:blank');
	await openAdmin(page, path);
}

/** What ACF itself answers for a field, read through WP-CLI. */
const stored = (object: string, id: number, name: string) => wpAcf<{ value: unknown }>('value', object, String(id), name).value;

/** What a test turned on and must turn off, whether it passed or not. */
const testCleanup: (() => void)[] = [];

test.beforeEach(() => {
	test.skip(!data.available, 'Advanced Custom Fields is not active on this site.');
});

test.afterEach(() => {
	testCleanup.splice(0).forEach((undo) => undo());
});

test("ACF's own screens stay native inside the shell", async ({ page }) => {
	const errors = collectErrors(page);

	// The field groups are a post type; the panel's posts list must not take its list over.
	await openAdmin(page, 'edit.php?post_type=acf-field-group');
	await expect(page.locator('#fd-posts-page')).toHaveCount(0);
	await expect(page.locator('#fd-menu')).toBeAttached();
	await expect(page.locator('#the-list')).toContainText('E2E member details');

	await openAdmin(page, 'edit.php?post_type=acf-post-type');
	await expect(page.locator('#fd-posts-page')).toHaveCount(0);
	await expect(page.locator('#the-list')).toContainText('E2E Books');

	expect(unexpected(errors)).toEqual([]);
});

test('a post type and a taxonomy registered by ACF open in the panel screens', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, `edit.php?post_type=${data.post_type}`);
	await expect(page.locator('#fd-posts-page')).toBeVisible();
	await expect(page.getByRole('heading', { name: 'E2E Books', level: 1 })).toBeVisible();
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, '#fd-posts-page');

	await openAdmin(page, `edit-tags.php?taxonomy=${data.taxonomy}&post_type=${data.post_type}`);
	await expect(page.locator('#fd-taxonomies-page')).toBeVisible();
	await expect(page.getByRole('heading', { name: 'E2E Genres', level: 1 })).toBeVisible();
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, '#fd-taxonomies-page');

	expect(unexpected(errors)).toEqual([]);
});

test("ACF's form assets are not loaded on a screen the panel replaced", async ({ page }) => {
	// Categories have a field group, so the native screen would load ACF's input script here.
	await openAdmin(page, 'edit-tags.php?taxonomy=category');
	await expect(page.locator('#fd-taxonomies-page')).toBeVisible();

	expect(await page.locator('script[src*="acf-input"], link[href*="acf-input"]').count()).toBe(0);
});

test('a field marked as a column is one in the list of what its group belongs to', async ({ page }, testInfo) => {
	const errors = collectErrors(page);
	const cells = (field: string) => page.locator(`[data-extension-column="acf-field_fd_${field}"]:visible`);

	// Users: a text and a list of choices, read by their labels. A password is never a column.
	await openAdmin(page, 'users.php');
	await expect(cells('nickname').filter({ hasText: 'Columnist' }).first()).toBeVisible();
	await expect(cells('tags').filter({ hasText: 'Music, Film' }).first()).toBeVisible();
	await expect(page.locator('#fd-users-page').getByText('Badge name').locator('visible=true').first()).toBeVisible();
	await expect(page.locator('[data-extension-column="acf-field_fd_pin"]')).toHaveCount(0);
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, '#fd-users-page');

	// Terms of a taxonomy the group is located on.
	await openAdmin(page, 'edit-tags.php?taxonomy=category');
	await expect(cells('term_tagline').filter({ hasText: 'Shelf of the week' }).first()).toBeVisible();
	await expectNoHorizontalScroll(page);

	// Posts: the group is located by category, so only the post in it has the cell filled.
	await openAdmin(page, 'edit.php');

	const list = page.locator('#fd-posts-page');

	await expect(list.getByText('E2E ACF listed post').locator('visible=true').first()).toBeVisible();

	// A phone's posts list keeps to the title, the status and the date, whoever added the column.
	if (testInfo.project.name !== 'phone') {
		await expect(list.getByText('Read in the list').locator('visible=true').first()).toBeVisible();
		await expect(list.getByText('Subtitle', { exact: true }).locator('visible=true').first()).toBeVisible();
	}

	await expectNoHorizontalScroll(page);

	expect(unexpected(errors)).toEqual([]);
});

test("a user's field group is read in a card and edited in a dialog", async ({ page }, testInfo) => {
	const errors = collectErrors(page);
	// One value per width: the three projects share the user.
	const name = `Ana ${testInfo.project.name}`;

	await openAdmin(page, `users.php#/user/${data.member}`);

	const card = page.locator('[data-acf-group="group_fd_e2e_user"]');

	await expect(card).toBeVisible();
	await expect(card).toContainText('Badge name');
	// The member is no editor: the group with a type the panel does not draw is not theirs.
	await expect(page.getByTestId('acf-undrawn')).toHaveCount(0);

	await card.getByRole('button', { name: 'Edit', exact: true }).click();

	const form = page.getByRole('dialog', { name: 'Edit E2E member details' });

	// A required field left empty is refused, with ACF's own message under it.
	await form.getByLabel('Badge name').fill('');
	await form.getByRole('button', { name: 'Save changes' }).click();
	await expect(form).toContainText('Badge name value is required');

	await form.getByLabel('Badge name').fill(name);
	await form.getByLabel('Seats').fill('4');

	// The second tab; the note shows only with the switch on.
	await form.getByRole('tab', { name: 'Choices' }).click();
	await expect(form.getByLabel('Lounge note')).toHaveCount(0);
	await form.getByRole('switch', { name: 'VIP' }).click();
	await form.getByLabel('Lounge note').fill('By the window');
	await form.getByRole('checkbox', { name: 'Music' }).check();

	// The city, inside a group of fields on the last tab, is required too.
	await form.getByRole('tab', { name: 'Dates' }).click();
	await form.getByRole('button', { name: 'Address' }).click();
	await form.getByLabel('City').fill('Recife');

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, '#fd-users-page');

	await form.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('User updated')).toBeVisible();
	await expect(card).toContainText(name);
	await expect(card).toContainText('By the window');

	expect(stored('user', data.member, 'fd_nickname')).toBe(name);
	expect(stored('user', data.member, 'fd_seats')).toBe('4');
	expect(stored('user', data.member, 'fd_tags')).toEqual(['music']);
	expect(String(stored('user', data.member, 'fd_vip'))).toBe('1');

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, '#fd-users-page');
	expect(unexpected(errors)).toEqual([]);
});

test('a field the panel does not draw is named, with the way to the classic screen', async ({ page }) => {
	await openAdmin(page, `users.php#/user/${data.editor}`);

	const notice = page.getByTestId('acf-undrawn');

	await expect(notice).toContainText('Place');
	await expect(notice.getByRole('link')).toHaveAttribute('href', /fd_classic=1/);
	// The group of every user is still drawn.
	await expect(page.locator('[data-acf-group="group_fd_e2e_user"]')).toBeVisible();
	await expect(page.locator('[data-acf-group="group_fd_e2e_undrawn"]')).toHaveCount(0);
});

test('a term is not saved while one of its custom fields is wrong, and stores them once it is', async ({ page }, testInfo) => {
	const errors = collectErrors(page);
	const name = `E2E ACF ${testInfo.project.name}`;

	await openAdmin(page, 'edit-tags.php?taxonomy=category#/new');

	const dialog = page.getByRole('dialog');

	await expect(dialog.locator('[data-acf-group="group_fd_e2e_term"]')).toBeVisible();
	await dialog.getByLabel('Name').fill(name);
	await dialog.getByRole('button', { name: 'Add', exact: true }).click();

	// The tagline is required: the term was not created.
	await expect(dialog).toContainText('Tagline value is required');
	expect(wpAcf<{ id: number }>('find', 'term', 'category', name).id).toBe(0);

	await dialog.getByLabel('Tagline').fill('Fresh every day');
	await dialog.getByRole('switch', { name: 'Featured' }).click();
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, '#fd-taxonomies-page');
	await dialog.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(page.getByText('Term added')).toBeVisible();

	const id = wpAcf<{ id: number }>('find', 'term', 'category', name).id;

	expect(id).toBeGreaterThan(0);
	expect(stored('term', id, 'fd_term_tagline')).toBe('Fresh every day');
	expect(String(stored('term', id, 'fd_term_featured'))).toBe('1');

	// The dialog of an existing term opens on what is stored.
	await reopen(page, `edit-tags.php?taxonomy=category#/term/${id}`);
	await expect(dialog.getByLabel('Tagline')).toHaveValue('Fresh every day');
	await dialog.getByLabel('Tagline').fill('Changed');
	await dialog.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('Term updated')).toBeVisible();
	expect(stored('term', id, 'fd_term_tagline')).toBe('Changed');

	expect(unexpected(errors)).toEqual([]);
});

test('a new user gets the custom fields of the dialog that created them', async ({ page }, testInfo) => {
	const login = `fd_e2e_acf_new_${testInfo.project.name}`;

	await openAdmin(page, 'users.php');
	await page.locator('#fd-users-page').getByRole('button', { name: 'Add user', exact: true }).first().click();

	const dialog = page.getByRole('dialog', { name: 'Add a user' });

	await dialog.getByLabel('Username').fill(login);
	await dialog.getByLabel('Email').fill(`${login}@example.test`);
	await dialog.getByRole('button', { name: 'Generate' }).click();

	// The badge name is required, and the form says so itself once the group is drawn: the dialog
	// stays open and nobody is created. (ACF's own refusal is what the term's spec reads.)
	const badge = dialog.getByLabel('Badge name');

	await expect(badge).toBeVisible();
	await dialog.getByRole('button', { name: 'Add user' }).click();
	expect(await badge.evaluate((input: HTMLInputElement) => input.validity.valueMissing)).toBe(true);
	await expect(dialog).toBeVisible();
	expect(wpAcf<{ id: number }>('find', 'user', login).id).toBe(0);

	await badge.fill('Newcomer');
	await dialog.getByRole('tab', { name: /Dates/ }).click();
	await dialog.getByRole('button', { name: 'Address' }).click();
	await dialog.getByLabel('City').fill('Recife');
	await dialog.getByRole('button', { name: 'Add user' }).click();
	await expect(dialog).toBeHidden();

	const id = wpAcf<{ id: number }>('find', 'user', login).id;

	expect(id).toBeGreaterThan(0);
	expect(stored('user', id, 'fd_nickname')).toBe('Newcomer');
	// A field nobody touched is stored with its default, as the native form does.
	expect(stored('user', id, 'fd_size')).toBe('m');
});

test('fields that point at a post, a user and an address are chosen and read back by their titles', async ({ page }, testInfo) => {
	const errors = collectErrors(page);
	const name = `E2E ACF genre ${testInfo.project.name}`;

	await openAdmin(page, `edit-tags.php?taxonomy=${data.taxonomy}&post_type=${data.post_type}#/new`);

	const dialog = page.getByRole('dialog');
	const field = (fieldName: string) => dialog.locator(`[data-acf-field="${fieldName}"]`);

	await expect(dialog.locator('[data-acf-group="group_fd_e2e_links"]')).toBeVisible();
	// Every type of the group is drawn: nothing is sent to the classic screen.
	await expect(dialog.getByTestId('acf-undrawn')).toHaveCount(0);
	await dialog.getByLabel('Name').fill(name);

	// A post is searched on the server and chosen from what it answers.
	await field('fd_genre_post').getByRole('searchbox').fill('E2E ACF lead');
	await field('fd_genre_post').getByRole('button', { name: /E2E ACF lead post/ }).click();
	await expect(field('fd_genre_post').getByRole('list', { name: 'Lead post' })).toContainText('E2E ACF lead post');

	// The owner's list holds only the role the field asks for.
	await field('fd_genre_owner').getByRole('searchbox').fill('fd_e2e_acf');
	await expect(field('fd_genre_owner').getByRole('button', { name: /fd_e2e_acf_editor/ })).toBeVisible();
	await expect(field('fd_genre_owner').getByRole('button', { name: /fd_e2e_acf_member/ })).toHaveCount(0);
	await field('fd_genre_owner').getByRole('button', { name: /fd_e2e_acf_editor/ }).click();

	await field('fd_genre_site').getByRole('textbox', { name: /Address/ }).fill('https://example.test/genre');
	await field('fd_genre_site').getByRole('textbox', { name: /Link text/ }).fill('Genre site');
	await field('fd_genre_video').getByRole('textbox').fill('https://example.test/video');

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, '#fd-taxonomies-page');
	await dialog.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(page.getByText('Term added')).toBeVisible();

	const id = wpAcf<{ id: number }>('find', 'term', data.taxonomy, name).id;

	expect(id).toBeGreaterThan(0);
	expect(Number(stored('term', id, 'fd_genre_post'))).toBe(data.lead);
	expect(Number(stored('term', id, 'fd_genre_owner'))).toBe(data.editor);
	expect(stored('term', id, 'fd_genre_site')).toEqual({ title: 'Genre site', url: 'https://example.test/genre', target: '' });

	// Opened again, the ids read as titles, and one can be taken out.
	await reopen(page, `edit-tags.php?taxonomy=${data.taxonomy}&post_type=${data.post_type}#/term/${id}`);
	await expect(field('fd_genre_post').getByRole('list', { name: 'Lead post' })).toContainText('E2E ACF lead post');
	await expect(field('fd_genre_owner').getByRole('list', { name: 'Owner' })).toContainText('ACF Editor');
	await field('fd_genre_post').getByRole('button', { name: 'Remove E2E ACF lead post' }).click();
	await dialog.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('Term updated')).toBeVisible();
	expect(stored('term', id, 'fd_genre_post') || '').toBe('');

	expect(unexpected(errors)).toEqual([]);
});

test("a comment's custom fields are saved with it, and not while one is wrong", async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, `edit-comments.php#/comment/${data.comment}`);

	const card = page.getByTestId('comment-acf');
	const save = page.getByRole('button', { name: 'Save changes' });

	await expect(card.locator('[data-acf-group="group_fd_e2e_comment"]')).toBeVisible();
	await expect(save).toBeDisabled();

	// Out of the range of the field: ACF refuses it and nothing is stored.
	await card.getByLabel('Rating').fill('9');
	await save.click();
	await expect(card).toContainText('5');
	expect(stored('comment', data.comment, 'fd_comment_rating') || '').toBe('');

	await card.getByLabel('Rating').fill('4');
	await card.getByRole('switch', { name: 'Verified reader' }).click();
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, '#fd-comments-page');
	await save.click();
	await expect(page.getByText('Comment updated')).toBeVisible();
	expect(String(stored('comment', data.comment, 'fd_comment_rating'))).toBe('4');
	expect(String(stored('comment', data.comment, 'fd_comment_verified'))).toBe('1');
	// Saved: there is nothing left to save or to warn about.
	await expect(save).toBeDisabled();

	// A field is saved together with a change to the comment itself.
	await page.getByLabel('Comment', { exact: true }).fill('E2E ACF review, edited');
	await card.getByLabel('Rating').fill('5');
	await save.click();
	await expect(page.getByText('Comment updated').first()).toBeVisible();
	await expect(save).toBeDisabled();
	expect(String(stored('comment', data.comment, 'fd_comment_rating'))).toBe('5');

	expect(unexpected(errors)).toEqual([]);
});

test("a file's custom fields are edited on its screen", async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, `upload.php#/file/${data.file}`);

	const card = page.getByTestId('media-acf');
	const save = page.getByRole('button', { name: 'Save changes' });

	await expect(card.locator('[data-acf-group="group_fd_e2e_file"]')).toBeVisible();

	// The credit is required: a license alone is refused.
	await card.getByLabel('License').click();
	await page.getByRole('option', { name: 'Creative Commons' }).click();
	await save.click();
	await expect(card).toContainText('Credit value is required');
	expect(stored('attachment', data.file, 'fd_file_license') || '').toBe('');

	await card.getByLabel('Credit').fill('Ana Lima');
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, '#fd-media-page');
	await save.click();
	await expect(page.getByText('File updated')).toBeVisible();
	expect(stored('attachment', data.file, 'fd_file_credit')).toBe('Ana Lima');
	expect(stored('attachment', data.file, 'fd_file_license')).toBe('cc');

	expect(unexpected(errors)).toEqual([]);
});

test("a post's field groups follow the category ticked in the editor and are saved with the post", async ({ page }, testInfo) => {
	const errors = collectErrors(page);
	const title = `E2E ACF article ${testInfo.project.name}`;

	// What is written here keeps the E2E prefix, which `content off` deletes.
	{
		await openAdmin(page, 'edit.php#/new');

		const editor = page.locator('[data-fd-component="post-editor"]');
		const details = editor.locator('[data-acf-group="group_fd_e2e_post"]');

		await editor.getByRole('textbox', { name: 'Title', exact: true }).fill(title);
		await expect(editor.getByRole('textbox', { name: 'Excerpt' })).toBeVisible();
		await expect(details).toHaveCount(0);

		// The groups are located at a category: ticking it brings them in, before anything is saved.
		await editor.getByRole('checkbox', { name: 'E2E ACF category' }).check();
		await expect(details).toBeVisible();
		await expect(editor.locator('[data-acf-group="group_fd_e2e_post_side"]')).toBeVisible();
		// And the first group hides the excerpt, as it does on the native editor.
		await expect(editor.getByRole('textbox', { name: 'Excerpt' })).toHaveCount(0);

		// The subtitle is required: the post is not created without it.
		await page.getByRole('button', { name: 'Save draft' }).click();
		await expect(details).toContainText('Subtitle value is required');
		await expect(page).toHaveURL(/#\/new$/);

		await details.getByLabel('Subtitle').fill('Told in three acts');
		await expectNoHorizontalScroll(page);
		await expectAccessible(page, '#fd-posts-page');
		await page.getByRole('button', { name: 'Save draft' }).click();
		await expect(page.getByText('Draft saved')).toBeVisible();
		await expect(page).toHaveURL(/#\/edit\/\d+$/);

		const id = Number(/#\/edit\/(\d+)/.exec(page.url())?.[1] ?? 0);

		expect(stored('post', id, 'fd_post_subtitle')).toBe('Told in three acts');

		// Opened again, the field holds what is stored; out of the category, the group leaves.
		await page.reload();
		await expect(details.getByLabel('Subtitle')).toHaveValue('Told in three acts');
		await editor.getByRole('checkbox', { name: 'E2E ACF category' }).uncheck();
		await expect(details).toHaveCount(0);
		await expect(editor.getByRole('textbox', { name: 'Excerpt' })).toBeVisible();

		expect(unexpected(errors)).toEqual([]);
	}
});

test("a product's field group follows its category and is saved with the product", async ({ page }) => {
	test.skip(!wooActive(), 'WooCommerce is off in this pass');

	const errors = collectErrors(page);
	const woo = wp<{ products: { simple: number }; paths: { products: string } }>('woo-data', 'on');

	try {
		await openAdmin(page, `${woo.paths.products}#/product/${woo.products.simple}`);

		const details = page.locator('[data-acf-group="group_fd_e2e_product"]');

		await expect(page.getByRole('textbox', { name: 'Product name', exact: true })).toHaveValue(/E2E/);
		await expect(details).toHaveCount(0);

		// The group is located at a product category: ticking it brings the group in.
		await page.getByRole('checkbox', { name: 'E2E ACF shelf' }).check();
		await expect(details).toBeVisible();

		// The origin is required: the product is not saved without it.
		await page.getByRole('button', { name: 'Update' }).click();
		await expect(details).toContainText('Origin value is required');

		await details.getByLabel('Origin').fill('Recife');
		await details.getByRole('switch', { name: 'Fragile' }).click();
		await expectNoHorizontalScroll(page);
		await expectAccessible(page, '#fd-products-page');
		await page.getByRole('button', { name: 'Update' }).click();
		await expect(page.getByText(/^Product saved/)).toBeVisible();

		expect(stored('post', woo.products.simple, 'fd_product_origin')).toBe('Recife');
		expect(String(stored('post', woo.products.simple, 'fd_product_fragile'))).toBe('1');

		await page.reload();
		await expect(details.getByLabel('Origin')).toHaveValue('Recife');

		// The classic editor is where the boxes of extensions are remembered. ACF's is drawn here:
		// it is not one of the extensions the editor sends to the classic one for.
		await openAdmin(page, `post.php?post=${woo.products.simple}&action=edit&fd_classic=1`);
		await expect(page.locator('#acf-group_fd_e2e_product')).toBeAttached();
		await openAdmin(page, `${woo.paths.products}#/product/${woo.products.simple}`);
		await expect(details).toBeVisible();
		await expect(page.locator('#fd-products-page')).not.toContainText('E2E product details, ');
		await expect(page.locator('#fd-products-page [data-fd-component="notice"]').filter({ hasText: 'E2E product details' })).toHaveCount(0);

		expect(unexpected(errors)).toEqual([]);
	} finally {
		wp('woo-data', 'off');
	}
});

test('a menu and one of its items keep their custom fields', async ({ page }) => {
	const errors = collectErrors(page);

	// The menus screen needs a theme with menus, which `menus on` activates.
	wpSite('menus', 'on');
	testCleanup.push(() => wpSite('menus', 'off'));

	await openAdmin(page, `nav-menus.php?menu=${data.menu}`);

	const root = page.locator('#fd-nav-menus-page');
	const settings = root.getByTestId('menu-settings');
	const saveMenu = root.getByRole('button', { name: 'Save menu' });

	// The menu's own group sits with its settings and is saved by "Save menu".
	await expect(settings.locator('[data-acf-group="group_fd_e2e_menu"]')).toBeVisible();
	await expect(saveMenu).toBeDisabled();
	await settings.getByLabel('Menu note').fill('Shown in the footer');
	await saveMenu.click();
	await expect(page.getByText('Menu saved')).toBeVisible();
	expect(stored('nav_menu', data.menu, 'fd_menu_note')).toBe('Shown in the footer');

	// An item's group is in its open row, with a button of its own.
	await root.getByRole('button', { name: 'Edit “E2E ACF link”' }).click();

	const fields = root.getByTestId('menu-item-acf');
	const saveFields = fields.getByRole('button', { name: 'Save fields' });

	await expect(fields.locator('[data-acf-group="group_fd_e2e_menu_item"]')).toBeVisible();
	// The menu's group is not repeated in each of its items.
	await expect(fields.locator('[data-acf-group="group_fd_e2e_menu"]')).toHaveCount(0);

	// The badge is required: the switch alone is refused.
	await fields.getByRole('switch', { name: 'Highlight' }).click();
	await saveFields.click();
	await expect(fields).toContainText('Badge value is required');

	await fields.getByLabel('Badge').fill('New');
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, '#fd-nav-menus-page');
	await saveFields.click();
	await expect(page.getByText('Fields saved')).toBeVisible();
	expect(stored('post', data.menu_item, 'fd_item_badge')).toBe('New');
	expect(String(stored('post', data.menu_item, 'fd_item_highlight'))).toBe('1');

	expect(unexpected(errors)).toEqual([]);
});
