import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive } from './support/wp';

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

/**
 * Follow a link to an address, as a link anywhere on the page would be followed. The link is put on
 * the page for the click: the menu does not reach every address, and where it sits depends on the width.
 */
async function follow(page: Page, path: string): Promise<void> {
	await page.evaluate((href) => {
		document.getElementById('fd-e2e-link')?.remove();

		const link = document.createElement('a');

		link.id = 'fd-e2e-link';
		link.href = href;
		link.textContent = 'e2e';
		link.style.cssText = 'position:fixed;inset:0 auto auto 0;z-index:2147483647';
		document.body.append(link);
	}, `/wp-admin/${path}`);
	await page.locator('#fd-e2e-link').click();
}

/** Every screen of WordPress itself the shell hosts, by an address of it and where it mounts. */
const CORE_SCREENS = [
	{ path: 'index.php', mount: 'fd-dashboard-page' },
	{ path: 'edit.php', mount: 'fd-posts-page' },
	{ path: 'edit.php?post_type=page', mount: 'fd-posts-page' },
	{ path: 'edit-tags.php?taxonomy=category', mount: 'fd-taxonomies-page' },
	{ path: 'upload.php', mount: 'fd-media-page' },
	{ path: 'edit-comments.php', mount: 'fd-comments-page' },
	{ path: 'themes.php', mount: 'fd-themes-page' },
	// Not nav-menus.php: it only exists under a theme with menus, which the site's theme may not be.
	// WordPress then answers with an error page, and the shell loads it as one.
	{ path: 'admin.php?page=plugin-manager', mount: 'fd-plugins-page' },
	{ path: 'users.php', mount: 'fd-users-page' },
	{ path: 'profile.php', mount: 'fd-users-page' },
	{ path: 'tools.php', mount: 'fd-tools-page' },
	{ path: 'export.php', mount: 'fd-tools-page' },
	{ path: 'site-health.php', mount: 'fd-site-health-page' },
	{ path: 'export-personal-data.php', mount: 'fd-privacy-page' },
	{ path: 'update-core.php', mount: 'fd-updates-page' },
	{ path: 'options-general.php', mount: 'fd-site-settings-page' },
	{ path: 'options-reading.php', mount: 'fd-site-settings-page' },
	{ path: 'options-connectors.php', mount: 'fd-connectors-page' },
];

/** The plugin's own pages. The design system is there on a development site only, which the e2e site is. */
const OWN_SCREENS = [
	{ path: 'admin.php?page=flexify-dashboard-settings', mount: 'fd-settings-app' },
	{ path: 'admin.php?page=flexify-dashboard-menucreator', mount: 'fd-menu-creator-app' },
	{ path: 'admin.php?page=flexify-dashboard-admin-notices', mount: 'flexify-dashboard-admin-notices-app' },
	{ path: 'admin.php?page=flexify-dashboard-activity-log', mount: 'fd-activity-log-page' },
	{ path: 'admin.php?page=flexify-dashboard-database-explorer', mount: 'fd-database-page' },
	{ path: 'admin.php?page=flexify-dashboard-role-editor', mount: 'fd-role-editor-page' },
	{ path: 'admin.php?page=flexify-dashboard-design-system', mount: 'fd-design-system-app' },
];

/**
 * Go through a list of screens by following links, starting from the users list, and check that each
 * one is drawn in the document that was loaded first.
 */
async function tour(page: Page, screens: { path: string; mount: string }[]): Promise<void> {
	const errors = collectErrors(page);

	await openAdmin(page, 'users.php');
	await expect(page.getByRole('heading', { name: 'Users', level: 1 })).toBeVisible();
	await mark(page);

	for (const screen of screens) {
		await test.step(screen.path, async () => {
			await follow(page, screen.path);

			// The address first: it changes when the swap happens, and two screens in a row may share a
			// mount point. It is the screen's own, plus whatever filters the screen adds (the dashboard does).
			const wanted = new URL(`/wp-admin/${screen.path}`, page.url());

			// Given time: Site Health runs its tests on the server before it answers, page load or not.
			await expect(page).toHaveURL((shown) => shown.pathname === wanted.pathname && [...wanted.searchParams].every(([name, value]) => shown.searchParams.get(name) === value), { timeout: 40_000 });
			await expect(page.locator(`#${screen.mount} h1`).first()).toBeVisible();
			expect(await sameDocument(page), 'still the document that was loaded').toBe(true);
			// One screen on the page: the previous one is gone, mount point and all.
			expect(await page.locator('#wpcontent > *').count()).toBe(1);
			await expectNoHorizontalScroll(page);
		});
	}

	expect(errors).toEqual([]);
}

test('every WordPress screen the panel draws is reached without loading a page', async ({ page }) => {
	test.setTimeout(240_000);
	await tour(page, CORE_SCREENS);
});

test('every page of the plugin itself is reached without loading a page', async ({ page }) => {
	test.setTimeout(120_000);
	await tour(page, OWN_SCREENS);
});

/** The store. Products share edit.php with posts, and wc-admin is several screens told apart by `path`. */
const STORE_SCREENS = [
	{ path: 'admin.php?page=wc-orders', mount: 'fd-orders-page' },
	{ path: 'edit.php?post_type=product', mount: 'fd-products-page' },
	{ path: 'admin.php?page=wc-admin', mount: 'fd-store-home-page' },
	{ path: 'admin.php?page=wc-admin&path=/analytics/overview', mount: 'fd-analytics-page' },
	{ path: 'admin.php?page=wc-admin&path=/customers', mount: 'fd-customers-page' },
	{ path: 'admin.php?page=wc-settings', mount: 'fd-store-settings-page' },
	{ path: 'admin.php?page=wc-status', mount: 'fd-status-page' },
	// And back out of the store, to a screen that shares a file with one of its own.
	{ path: 'edit.php', mount: 'fd-posts-page' },
];

test('every screen of the store is reached without loading a page', async ({ page }) => {
	test.skip(!wooActive(), 'The store screens need WooCommerce.');
	test.setTimeout(180_000);
	await tour(page, STORE_SCREENS);
});

test('the legacy reports address lands on Analytics without loading a page', async ({ page }) => {
	test.skip(!wooActive(), 'The store screens need WooCommerce.');

	await openAdmin(page, 'users.php');
	await mark(page);
	await follow(page, 'admin.php?page=wc-reports');

	await expect(page).toHaveURL(/page=wc-admin&path=\/analytics\/overview/);
	await expect(page.locator('#fd-analytics-page h1').first()).toBeVisible();
	expect(await sameDocument(page)).toBe(true);
});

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

test('a screen the panel does not host still loads as a page', async ({ page }) => {
	await openAdmin(page, 'edit-comments.php');
	await mark(page);

	// The page editor is WordPress's own page, scripts and all (a blog post is written in the panel).
	await follow(page, 'post-new.php?post_type=page');

	await expect(page).toHaveURL(/post-new\.php/);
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
