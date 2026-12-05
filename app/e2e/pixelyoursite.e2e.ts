import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wpPixelYourSite } from './support/wp';

/**
 * What the panel shows of PixelYourSite's purchase report (`Integrations\PixelYourSite`).
 *
 * The specs do not install the plugin: on a site without it, or in the pass without WooCommerce,
 * the fixture answers `available: false` and everything here is skipped. With it, the fixture gives
 * the Meta tag an ID and creates two orders: one whose thank-you page sent the Purchase and one
 * that never did.
 *
 * Titles and labels are read from what the page prints, never written here: the site's language
 * decides them.
 */

type Data = { available: boolean; tracked: number; untracked: number; pixel: string; orders: string };

/** A widget as the dashboard page prints it in `#fd-dashboard-widgets`. */
type Printed = { id: string; title: string };

const DASHBOARD = '#fd-dashboard-page';

let data: Data;

test.beforeAll(() => {
	data = wpPixelYourSite<Data>('data', 'on');
});

test.afterAll(() => {
	wpPixelYourSite('data', 'off');
});

test.beforeEach(async ({ page }) => {
	test.skip(!data.available, 'PixelYourSite, or WooCommerce, is not active on this site.');

	// Every test starts from the default layout, with no card hidden.
	await page.addInitScript(() => {
		localStorage.removeItem('flexify-dashboard:dashboard-layout:v1');
		localStorage.removeItem('flexify-dashboard:dashboard-visibility:v2');
	});
});

/** The card of one of the integration's widgets, by the title the page printed for it. */
async function widgetCard(page: Page, id: string) {
	const printed = await page.evaluate(() => JSON.parse(document.getElementById('fd-dashboard-widgets')?.textContent || '[]') as Printed[]);
	const widget = printed.find((entry) => entry.id === id);

	expect(widget, `${id} is printed`).toBeTruthy();

	const card = page.locator(`${DASHBOARD} section`, { has: page.getByRole('heading', { name: widget!.title, exact: true }) });

	await card.scrollIntoViewIfNeeded();
	await expect(card.locator('[data-fd-component="declarative-widget"]'), id).toBeVisible();
	await expect(card.locator('[data-fd-component="declarative-widget"] [data-fd-component="notice"]'), id).toHaveCount(0);

	return card;
}

test('the dashboard shows the purchases tracked, where they were sent and how the tracking is set up', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, '?dashboard_category=ecommerce');
	await expect(page.locator(DASHBOARD)).toBeVisible();

	// One of the fixture's two orders was tracked, so the share is a number above zero.
	const purchases = await widgetCard(page, 'pixelyoursite-purchases');
	await expect(purchases).toContainText(/[1-9]\d*([.,]\d+)?\s?%/);

	// The tracked order went to the only tag with an ID.
	const platforms = await widgetCard(page, 'pixelyoursite-platforms');
	await expect(platforms.getByRole('listitem').filter({ hasText: 'Meta' })).toBeVisible();

	// The Meta tag has no Conversion API token: at least one check is listed.
	const audit = await widgetCard(page, 'pixelyoursite-audit');
	expect(await audit.getByRole('listitem').count()).toBeGreaterThan(0);
	await expect(audit.getByRole('listitem').filter({ hasText: 'Meta' })).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, DASHBOARD);
	expect(errors).toEqual([]);
});

test('the dashboard adds up the sales by where the buyer came from', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, '?dashboard_category=ecommerce');
	await expect(page.locator(DASHBOARD)).toBeVisible();

	// The visit of the order counts, not the first one: the tracked order came back from Instagram.
	const sources = await widgetCard(page, 'pixelyoursite-sources');
	await expect(sources.getByRole('listitem').filter({ hasText: 'instagram.com' })).toBeVisible();
	await expect(sources.getByRole('listitem').filter({ hasText: 'google.com' })).toHaveCount(0);

	const campaigns = await widgetCard(page, 'pixelyoursite-campaigns');
	await expect(campaigns.getByRole('listitem').filter({ hasText: 'E2E Spring' })).toBeVisible();

	const landings = await widgetCard(page, 'pixelyoursite-landings');
	await expect(landings.getByRole('listitem').filter({ hasText: '/e2e-offer' })).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, DASHBOARD);
	expect(errors).toEqual([]);
});

test("the setup widget leads to the plugin's tools and sends the summary e-mail to whoever asks", async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, '?dashboard_category=ecommerce');

	const audit = await widgetCard(page, 'pixelyoursite-audit');

	// Shortcuts are plain links to the plugin's own screens.
	await expect(audit.locator('[data-widget-action="utm"]')).toHaveAttribute('href', /page=pixelyoursite_utm/);
	await expect(audit.locator('[data-widget-action="system"]')).toHaveAttribute('href', /page=pixelyoursite_report/);

	// A test goes out even without purchases, to the address of the user who pressed the button.
	const sent = page.waitForResponse((response) => response.url().includes('pixelyoursite/summary-email') && response.request().method() === 'POST');

	await audit.locator('[data-widget-action="summary-email"]').click();
	expect((await sent).status()).toBe(200);
	await expect(page.locator('[data-fd-component="toast"]').filter({ hasText: '@' })).toBeVisible();

	expect(errors).toEqual([]);
});

const ORDERS ='#fd-orders-page';

const orderLink = (page: Page, id: number) => page.locator(ORDERS).getByRole('link', { name: `#${id}`, exact: true });

test('the orders list is narrowed to a verdict, from the address the widget links to', async ({ page }) => {
	const errors = collectErrors(page);

	// The address the dashboard widget links to, with another verdict.
	await openAdmin(page, `${data.orders}#/?x_pys_purchase=tracked`);
	await expect(orderLink(page, data.tracked)).toBeVisible();
	await expect(orderLink(page, data.untracked)).toHaveCount(0);

	await openAdmin(page, `${data.orders}#/?x_pys_purchase=not_tracked&search=e2e-untracked%40example.com`);
	await expect(orderLink(page, data.untracked)).toBeVisible();
	await expect(orderLink(page, data.tracked)).toHaveCount(0);

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ORDERS);
	expect(errors).toEqual([]);
});

test("an order's details show what PixelYourSite recorded: the tags, the visit and the identifiers", async ({ page }) => {
	const errors = collectErrors(page);
	const panel = page.locator('[data-order-panel="pixelyoursite-purchase"]');

	await openAdmin(page, `${data.orders}#/order/${data.tracked}`);
	await expect(panel).toBeVisible();
	// The tag the Purchase went to, with its ID shortened as the plugin shows it.
	await expect(panel.getByText('Meta', { exact: true })).toBeVisible();
	await expect(panel.getByText('1111...1111')).toBeVisible();
	// The first visit and the visit of the order, as the checkout stored them.
	await expect(panel.getByText('google.com')).toBeVisible();
	await expect(panel.getByText('instagram.com')).toBeVisible();
	await expect(panel.getByText(/E2E Spring/).first()).toBeVisible();
	// The test user manages the site, so identifiers come whole.
	await expect(panel.getByText('fb.1.1700000000000.E2EClickId')).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ORDERS);

	// An order whose thank-you page never loaded has a verdict and nothing else to show.
	await openAdmin(page, `${data.orders}#/order/${data.untracked}`);
	await expect(panel).toBeVisible();
	await expect(panel.getByText('Meta', { exact: true })).toBeVisible();
	await expect(panel.getByText('google.com')).toHaveCount(0);

	expect(errors).toEqual([]);
});
