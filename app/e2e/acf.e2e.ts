import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wp, wpAcf } from './support/wp';

/**
 * The Advanced Custom Fields integration (`Integrations\ACF`).
 *
 * The specs do not install the plugin: on a site without it the fixture answers
 * `available: false` and everything here is skipped. With it, `data on` imports the field groups,
 * the post type and the taxonomy of `support/acf-groups.php` and creates the objects the specs
 * edit; `data off` deletes all of it.
 */

type Data = { available: boolean; member: number; editor: number; category: number; post_type: string; taxonomy: string };

let data: Data;

test.beforeAll(() => {
	// The users screen is the panel's only with the setting on.
	wp('admin', 'on');
	data = wpAcf<Data>('data', 'on');
});

test.afterAll(() => {
	wpAcf('data', 'off');
	wp('admin', 'off');
});

/** What ACF itself answers for a field, read through WP-CLI. */
const stored = (object: string, id: number, name: string) => wpAcf<{ value: unknown }>('value', object, String(id), name).value;

test.beforeEach(() => {
	test.skip(!data.available, 'Advanced Custom Fields is not active on this site.');
});

test("ACF's own screens stay native inside the shell", async ({ page }) => {
	const errors = collectErrors(page);

	// The field groups are a post type; the panel's posts list must not take its list over.
	await openAdmin(page, 'edit.php?post_type=acf-field-group');
	await expect(page.locator('#fd-posts-page')).toHaveCount(0);
	await expect(page.locator('#fd-menu')).toBeVisible();
	await expect(page.locator('#the-list')).toContainText('E2E member details');

	await openAdmin(page, 'edit.php?post_type=acf-post-type');
	await expect(page.locator('#fd-posts-page')).toHaveCount(0);
	await expect(page.locator('#the-list')).toContainText('E2E Books');

	expect(errors).toEqual([]);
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

	expect(errors).toEqual([]);
});

test("ACF's form assets are not loaded on a screen the panel replaced", async ({ page }) => {
	// Categories have a field group, so the native screen would load ACF's input script here.
	await openAdmin(page, 'edit-tags.php?taxonomy=category');
	await expect(page.locator('#fd-taxonomies-page')).toBeVisible();

	expect(await page.locator('script[src*="acf-input"], link[href*="acf-input"]').count()).toBe(0);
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
	expect(errors).toEqual([]);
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
