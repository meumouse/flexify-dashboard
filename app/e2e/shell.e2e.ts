import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive } from './support/wp';

/**
 * The frame around every wp-admin screen, at the three widths it changes shape at: a TailAdmin
 * sidebar on the desktop, a drawer on the tablet, an app with a bottom tab bar on the phone.
 */

const SIDEBAR = '#fd-menu';
const TOPBAR = '#fd-toolbar';

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => {
		// Each test starts from the default layout: expanded sidebar, the scheme of the system.
		if (!sessionStorage.getItem('fd-e2e-kept')) {
			localStorage.removeItem('fd-menu-minimised');
			localStorage.removeItem('uipc_theme');
		}
	});
});

test('the shell renders without errors, accessible and within the width', async ({ page }, info) => {
	const errors = collectErrors(page);

	await openAdmin(page);
	await expect(page.locator(TOPBAR)).toBeVisible();

	if (info.project.name === 'desktop') {
		await expect(page.locator(SIDEBAR)).toBeVisible();
		await expectAccessible(page, SIDEBAR);
	} else {
		await expect(page.locator(SIDEBAR).first()).toBeHidden();
	}

	await expectAccessible(page, TOPBAR);
	await expectNoHorizontalScroll(page);
	expect(errors).toEqual([]);
});

test('desktop: a closed menu item shows its pages beside the sidebar on hover and on keyboard focus', async ({ page }, info) => {
	test.skip(info.project.name !== 'desktop', 'The sidebar is a drawer below 1024px, and a touch has no hover.');

	await openAdmin(page);

	const sidebar = page.locator(SIDEBAR);
	const posts = sidebar.getByRole('link', { name: 'Posts', exact: true });
	const flyout = page.locator('[data-fd-component="submenu-flyout"]');

	await posts.hover();
	await expect(flyout).toBeVisible();
	await expect(flyout).toHaveAccessibleName('Posts');

	// Beside the sidebar, not over its rows, and whole inside the window.
	const edge = await sidebar.boundingBox();
	const box = await flyout.boundingBox();

	expect(box!.x).toBeGreaterThanOrEqual(edge!.x + edge!.width);
	expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height);

	await expectAccessible(page, '[data-fd-component="submenu-flyout"]');
	await page.screenshot({ path: info.outputPath('submenu-flyout.png') });

	// The pointer crosses the gap to the panel without losing it.
	await flyout.getByRole('link', { name: 'Categories' }).hover();
	await expect(flyout).toBeVisible();

	await page.mouse.move(900, 500);
	await expect(flyout).toBeHidden();

	// The keyboard gets the same pages: the panel follows the link in the tab order.
	await posts.focus();
	await page.keyboard.press('Shift+Tab');
	await page.keyboard.press('Tab');
	await expect(flyout).toBeVisible();

	await page.keyboard.press('Escape');
	await expect(flyout).toBeHidden();

	await posts.hover();
	await flyout.getByRole('link', { name: 'Categories' }).click();
	await expect(page).toHaveURL(/edit-tags\.php\?taxonomy=category/);
});

test('desktop: the sidebar navigates and collapses to a rail that is remembered', async ({ page }, info) => {
	test.skip(info.project.name !== 'desktop', 'The sidebar is a drawer below 1024px.');

	await openAdmin(page);

	const sidebar = page.locator(SIDEBAR);

	await sidebar.getByRole('link', { name: 'Media', exact: true }).click();
	await expect(page).toHaveURL(/upload\.php/);
	await expect(sidebar.getByRole('link', { name: 'Media', exact: true })).toHaveAttribute('aria-current', 'page');

	await page.getByRole('button', { name: 'Toggle sidebar' }).click();
	await expect.poll(async () => (await sidebar.boundingBox())?.width).toBe(90);

	// Resting on an item widens the rail over the page, with its labels whole; the page does not move.
	await sidebar.getByRole('link', { name: 'Media', exact: true }).hover();
	await expect.poll(async () => (await sidebar.boundingBox())?.width).toBeGreaterThan(200);
	await expect.poll(async () => (await page.locator('.fd-sidebar-container').boundingBox())?.width).toBe(90);
	await page.screenshot({ path: info.outputPath('sidebar-rail-hover.png') });

	await page.mouse.move(900, 500);
	await expect.poll(async () => (await sidebar.boundingBox())?.width).toBe(90);

	await page.evaluate(() => sessionStorage.setItem('fd-e2e-kept', '1'));
	await page.reload();
	await expect.poll(async () => (await page.locator(SIDEBAR).boundingBox())?.width).toBe(90);
	await expect(page.locator(SIDEBAR).getByRole('link', { name: 'Media', exact: true })).toBeVisible();
});

test('every top-level menu item links to a page that loads', async ({ page }) => {
	await openAdmin(page);

	const items = await page.locator('#fd-admin-menu').evaluate((tag) => JSON.parse(tag.textContent ?? '[]') as { type?: string; name?: string; url?: string }[]);
	const links = items.filter((item) => item.type !== 'separator' && item.url?.startsWith(new URL(page.url()).origin));

	expect(links.length).toBeGreaterThan(5);

	if (wooActive()) {
		expect(links.map((item) => item.name)).toContain('WooCommerce');
	}

	/*
	 * A parent whose slug has no page of its own (WooCommerce, Marketing) must link to its first
	 * child: `admin.php?page=woocommerce` answers 500 with "Cannot load woocommerce.".
	 */
	for (const { name, url } of links) {
		const response = await page.request.get(url as string);

		expect(response.status(), `${name} → ${url}`).toBeLessThan(400);
		expect(await response.text(), `${name} → ${url}`).not.toMatch(/Cannot load |Sorry, you are not allowed to access this page/);
	}
});

test('the search palette opens with the keyboard and goes to a menu entry', async ({ page, isMobile }) => {
	await openAdmin(page);

	if (isMobile) {
		await page.getByRole('button', { name: 'Search…' }).click();
	} else {
		await page.keyboard.press('Control+k');
	}

	const palette = page.getByRole('dialog', { name: 'Search' });

	await expect(palette).toBeVisible();
	await palette.getByRole('combobox').fill('Media');
	await expect(palette.getByRole('option', { name: /Media/ }).first()).toBeVisible();
	await page.keyboard.press('Enter');

	await expect(page).toHaveURL(/upload\.php/);
});

test('notifications open under the bell, or in a side panel on a phone', async ({ page }, info) => {
	await openAdmin(page);

	const bell = page.getByTestId('notifications-button');

	await bell.click();

	const panel = page.getByRole('dialog', { name: 'Notifications' });

	await expect(panel).toBeVisible();
	await expect(bell).toHaveAttribute('aria-expanded', 'true');
	await expectAccessible(page, '[data-fd-component="notifications"]');
	// A list of messages: each one is a neutral card like a toast, not a tinted box.
	await expect(panel.locator('[data-fd-component="notice"]:not([data-fd-plain])')).toHaveCount(0);

	if (info.project.name === 'phone') {
		expect(await panel.evaluate((element) => element.matches(':modal'))).toBe(true);
	} else {
		// A popover hanging from the bell, its right edge lined up with the bell's.
		expect(await panel.evaluate((element) => element.matches(':modal'))).toBe(false);

		const [bellBox, panelBox] = await Promise.all([bell.boundingBox(), panel.boundingBox()]);

		expect(panelBox!.y).toBeGreaterThan(bellBox!.y + bellBox!.height);
		expect(Math.abs(panelBox!.x + panelBox!.width - (bellBox!.x + bellBox!.width))).toBeLessThan(2);

		// The bell closes what it opened.
		await bell.click();
		await expect(panel).toBeHidden();
		await bell.click();
		await expect(panel).toBeVisible();
	}

	await page.keyboard.press('Escape');
	await expect(panel).toBeHidden();
});

test('the colour scheme switches and is remembered across pages', async ({ page }, info) => {
	test.skip(info.project.name === 'phone', 'On a phone the switch lives in the quick actions.');

	await openAdmin(page);

	const wasDark = await page.evaluate(() => document.body.classList.contains('dark'));

	await page.getByTestId('color-scheme-toggle').click();
	await expect.poll(() => page.evaluate(() => document.body.classList.contains('dark'))).toBe(!wasDark);

	await page.evaluate(() => sessionStorage.setItem('fd-e2e-kept', '1'));
	await openAdmin(page, 'upload.php');
	expect(await page.evaluate(() => document.body.classList.contains('dark'))).toBe(!wasDark);
	await expectAccessible(page, TOPBAR);
});

test('tablet: the menu opens as a drawer', async ({ page }, info) => {
	test.skip(info.project.name !== 'tablet', 'Only the tablet opens the sidebar as a drawer.');

	await openAdmin(page);
	await page.getByRole('button', { name: 'Open the menu' }).click();

	const drawer = page.getByRole('dialog', { name: 'Menu' });

	await expect(drawer).toBeVisible();
	expect(await drawer.evaluate((element) => element.matches(':modal'))).toBe(true);
	await drawer.getByRole('link', { name: 'Media', exact: true }).click();
	await expect(page).toHaveURL(/upload\.php/);
});

test('phone: a tab bar holds the main destinations and "More" opens the whole menu', async ({ page }, info) => {
	test.skip(info.project.name !== 'phone', 'The tab bar is for phones.');

	await openAdmin(page);

	const tabs = page.getByRole('navigation', { name: 'Main sections' });

	await expect(tabs).toBeVisible();
	await expect(tabs.getByRole('link', { name: 'Dashboard' })).toBeVisible();
	await expect(tabs.getByRole('link', { name: 'Orders' })).toHaveCount(wooActive() ? 1 : 0);
	await expect(tabs.getByRole('link', { name: 'Products' })).toHaveCount(wooActive() ? 1 : 0);
	await expect(tabs.getByRole('link', { name: 'Posts' })).toBeVisible();

	// Every target is at least 44px tall: thumbs, not pointers.
	for (const box of await tabs.getByRole('link').evaluateAll((links) => links.map((link) => link.getBoundingClientRect().height))) {
		expect(box).toBeGreaterThanOrEqual(44);
	}

	await tabs.getByRole('button', { name: 'More' }).click();

	const sheet = page.getByRole('dialog', { name: 'Menu' });

	await expect(sheet).toBeVisible();
	expect(await sheet.evaluate((element) => element.matches(':modal'))).toBe(true);
	await expect(sheet.getByRole('link', { name: 'Users', exact: true })).toBeVisible();
	await expectAccessible(page, '[data-fd-component="tab-bar"]');

	await sheet.getByRole('link', { name: 'Media', exact: true }).click();
	await expect(page).toHaveURL(/upload\.php/);
	await expectNoHorizontalScroll(page);
});
