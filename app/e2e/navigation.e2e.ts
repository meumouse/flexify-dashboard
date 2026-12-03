import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';

/**
 * Going from one screen of the panel to another swaps the screen in place: the document stays, the
 * shell stays, a bar at the top shows the wait, and the address, the title, the current menu item
 * and the browser's back and forward behave as they would after a page load.
 */

/** Set on the document that was loaded; it is gone the moment the browser loads another one. */
const MARK = '__fdSameDocument';

const mark = (page: Page) => page.evaluate((name) => ((window as unknown as Record<string, boolean>)[name] = true), MARK);
const sameDocument = (page: Page) => page.evaluate((name) => (window as unknown as Record<string, boolean>)[name] === true, MARK);

/** Follow an item of the admin menu, wherever this width keeps the menu. */
async function followMenu(page: Page, info: TestInfo, name: string): Promise<void> {
	if (info.project.name === 'tablet') {
		await page.getByRole('button', { name: 'Open the menu' }).click();
		await page.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name, exact: true }).click();
	} else if (info.project.name === 'phone') {
		await page.getByRole('navigation', { name: 'Main sections' }).getByRole('button', { name: 'More' }).click();
		await page.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name, exact: true }).click();
	} else {
		await page.locator('#fd-menu').getByRole('link', { name, exact: true }).click();
	}
}

test('a menu link to another screen of the panel swaps the screen without loading a page', async ({ page }, info) => {
	const errors = collectErrors(page);
	const documents: string[] = [];

	await openAdmin(page, 'edit-comments.php');
	await expect(page.getByRole('heading', { name: 'Comments', level: 1 })).toBeVisible();
	await mark(page);

	page.on('request', (request) => {
		if (request.isNavigationRequest()) {
			documents.push(request.url());
		}
	});

	await followMenu(page, info, 'Users');

	await expect(page.getByRole('heading', { name: 'Users', level: 1 })).toBeVisible();
	await expect(page.getByRole('link', { name: /E2E Admin/ })).toBeVisible();
	// The screen's router writes its root route into the address as it starts.
	await expect(page).toHaveURL(/\/wp-admin\/users\.php(#\/)?$/);
	await expect(page).toHaveTitle(/^Users/);
	expect(await sameDocument(page)).toBe(true);
	expect(documents).toEqual([]);

	// What was open to choose the screen is closed, and the screen is the only one on the page.
	await expect(page.getByRole('dialog', { name: 'Menu' })).toBeHidden();
	await expect(page.locator('#fd-comments-page')).toHaveCount(0);

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, '#fd-users-page');
	expect(errors).toEqual([]);
});

test('the menu marks the screen that was swapped in', async ({ page }, info) => {
	test.skip(info.project.name !== 'desktop', 'The current item is the same data at every width; the sidebar is where it is always on screen.');

	await openAdmin(page, 'edit-comments.php');

	const menu = page.locator('#fd-menu');

	await expect(menu.locator('[aria-current="page"]')).toHaveText(/Comments/);
	await menu.getByRole('link', { name: 'Media', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Media', level: 1 })).toBeVisible();

	await expect(menu.locator('[aria-current="page"]')).toHaveCount(1);
	await expect(menu.locator('[aria-current="page"]')).toHaveText(/Library|Media/);
});

test('back and forward move between the screens, still without a page load', async ({ page }, info) => {
	await openAdmin(page, 'edit-comments.php');
	await mark(page);

	await followMenu(page, info, 'Users');
	await expect(page.getByRole('heading', { name: 'Users', level: 1 })).toBeVisible();

	// A route inside the screen is the screen's own business, and survives the trip.
	await page.getByRole('link', { name: /E2E Admin/ }).click();
	await expect(page).toHaveURL(/users\.php#\/user\/\d+$/);

	await page.goBack();
	await expect(page).toHaveURL(/users\.php(#\/)?$/);
	await page.goBack();
	await expect(page.getByRole('heading', { name: 'Comments', level: 1 })).toBeVisible();
	await expect(page).toHaveURL(/edit-comments\.php/);

	await page.goForward();
	await expect(page.getByRole('heading', { name: 'Users', level: 1 })).toBeVisible();
	expect(await sameDocument(page)).toBe(true);
});

test('the bar at the top shows while the next screen is on its way', async ({ page }, info) => {
	await openAdmin(page, 'edit-comments.php');

	// Hold the answer back, so the wait is long enough to see.
	await page.route('**/wp-admin/users.php', async (route) => {
		if (route.request().headers()['x-flexify-screen']) {
			await new Promise((resolve) => setTimeout(resolve, 800));
		}

		await route.continue();
	});

	const bar = page.locator('#flexify-dashboard-app-wrapper [data-fd-component="navigation-progress"]');

	await expect(bar).toBeHidden();
	await followMenu(page, info, 'Users');
	await expect(bar).toBeVisible();
	await expect(bar).toHaveAccessibleName('Loading the screen');
	await expect(page.getByRole('heading', { name: 'Users', level: 1 })).toBeVisible();
	await expect(bar).toBeHidden();
});

test('a screen the panel does not host still loads as a page', async ({ page }, info) => {
	await openAdmin(page, 'edit-comments.php');
	await mark(page);

	await followMenu(page, info, 'Posts');

	await expect(page).toHaveURL(/edit\.php/);
	expect(await sameDocument(page)).toBe(false);
});

test('with instant navigation switched off every link loads its page', async ({ page }, info) => {
	// The setting travels on the boot tag; changing it there is what saving it would do on the next load.
	await page.addInitScript(() => {
		// Module scripts run before DOMContentLoaded, so the tag is changed as it is parsed.
		const observer = new MutationObserver(() => {
			const tag = document.getElementById('fd-script');

			if (!tag) {
				return;
			}

			const settings = JSON.parse(tag.getAttribute('flexify-dashboard-settings') || '{}') as Record<string, unknown>;

			observer.disconnect();
			tag.setAttribute('flexify-dashboard-settings', JSON.stringify({ ...settings, disable_instant_navigation: true }));
		});

		observer.observe(document, { childList: true, subtree: true });
	});

	await openAdmin(page, 'edit-comments.php');
	await mark(page);
	await followMenu(page, info, 'Users');

	await expect(page.getByRole('heading', { name: 'Users', level: 1 })).toBeVisible();
	expect(await sameDocument(page)).toBe(false);
});
