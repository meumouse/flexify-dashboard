import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wpAcf } from './support/wp';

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
	data = wpAcf<Data>('data', 'on');
});

test.afterAll(() => {
	wpAcf('data', 'off');
});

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
