import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wp } from './support/wp';

/**
 * The dashboard: sections and period in the address, cards that can be hidden and reordered, the
 * store section only where there is a store, and widgets other plugins describe as data.
 */

const ROOT = '#fd-dashboard-page';
const cardTitles = (page: import('@playwright/test').Page) => page.locator(`${ROOT} [data-fd-component="dashboard-card"] h3`).allTextContents();

test.beforeAll(() => {
	wp('widgets', 'on');
});

test.afterAll(() => {
	wp('widgets', 'off');
});

test.beforeEach(async ({ page }) => {
	// Each test starts from the default layout.
	await page.addInitScript(() => {
		if (!sessionStorage.getItem('fd-e2e-kept')) {
			localStorage.removeItem('flexify-dashboard:dashboard-layout:v1');
			localStorage.removeItem('flexify-dashboard:dashboard-visibility:v2');
		}
	});
});

test('the dashboard renders its cards without errors, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, '?dashboard_category=overview');
	await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
	await expect(page.locator(`${ROOT} [data-fd-component="dashboard-card"]`).first()).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Server health' })).toBeVisible();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('the store section exists only with WooCommerce', async ({ page }) => {
	await openAdmin(page);

	const sections = page.getByRole('tablist', { name: 'Dashboard sections' });

	await expect(sections.getByRole('tab', { name: 'Overview' })).toBeVisible();
	await expect(sections.getByRole('tab', { name: 'e-Commerce' })).toHaveCount(wooActive() ? 1 : 0);

	if (wooActive()) {
		// With a store, the store section leads and is the one that opens.
		await expect(sections.getByRole('tab')).toHaveText(['e-Commerce', 'Analytics', 'Overview']);
		await expect(sections.getByRole('tab', { name: 'e-Commerce' })).toHaveAttribute('aria-selected', 'true');
		await expect(page.getByRole('heading', { name: 'Store overview' })).toBeVisible();

		await sections.getByRole('tab', { name: 'Overview' }).click();
		await sections.getByRole('tab', { name: 'e-Commerce' }).click();
		await expect(page).toHaveURL(/dashboard_category=ecommerce/);
		await expect(page.getByRole('heading', { name: 'Store overview' })).toBeVisible();
	}
});

test('the period travels in the address', async ({ page }) => {
	await openAdmin(page);
	await page.getByRole('button', { name: /^Period:/ }).click();
	await page.getByRole('dialog', { name: 'Choose a period' }).getByRole('button', { name: 'Last 30 days' }).click();

	await expect(page.getByRole('button', { name: /^Period:.*Last 30 days/ })).toBeVisible();

	const url = new URL(page.url());
	const from = new Date(`${url.searchParams.get('date_from')}T00:00:00`);
	const to = new Date(`${url.searchParams.get('date_to')}T00:00:00`);

	expect(Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1).toBe(30);
});

test('a card can be hidden, and stays hidden after a reload', async ({ page }) => {
	await openAdmin(page, '?dashboard_category=overview');
	await page.getByRole('button', { name: 'Cards' }).click();

	const dialog = page.getByRole('dialog', { name: 'Cards on the dashboard' });

	await dialog.getByRole('checkbox', { name: 'Server health' }).click();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('heading', { name: 'Server health' })).toHaveCount(0);

	await page.evaluate(() => sessionStorage.setItem('fd-e2e-kept', '1'));
	await page.reload();
	await expect(page.locator(`${ROOT} [data-fd-component="dashboard-card"]`).first()).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Server health' })).toHaveCount(0);
});

test('a card moves with the keyboard', async ({ page, isMobile }) => {
	test.skip(isMobile, 'Cards are a single column on a phone; there is no order to change by hand.');

	await openAdmin(page, '?dashboard_category=overview');
	await expect(page.locator(`${ROOT} [data-fd-component="dashboard-card"]`).nth(1)).toBeVisible();

	const [first, second] = await cardTitles(page);

	await page.getByRole('button', { name: `Move ${first}` }).focus();
	await page.keyboard.press('ArrowDown');

	await expect.poll(async () => (await cardTitles(page)).slice(0, 2)).toEqual([second, first]);
});

test('a dragged card shows where it will land, goes back on Escape and lands there on release', async ({ page, isMobile }) => {
	test.skip(isMobile, 'Cards are a single column on a phone; there is no order to change by hand.');

	await openAdmin(page, '?dashboard_category=overview');

	const cards = page.locator(`${ROOT} [data-fd-component="dashboard-card"]`);
	const slot = page.locator(`${ROOT} [data-fd-component="dashboard-drop-slot"]`);

	await expect(cards.nth(1)).toBeVisible();

	const [first, second] = await cardTitles(page);
	const target = (await cards.nth(1).boundingBox())!;

	const pickUpAndHoldOverTarget = async () => {
		await cards.nth(0).hover();

		const handle = (await page.getByRole('button', { name: `Move ${first}` }).boundingBox())!;

		await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
		await page.mouse.down();
		await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 12 });

		// The slot stands where the second card was, at the held card's size, before anything is saved.
		await expect.poll(async () => Math.round(((await slot.boundingBox())?.x ?? -1) - target.x)).toBe(0);
		await expect(page.locator(`${ROOT} [data-fd-dragging]`)).toHaveCount(1);
	};

	await pickUpAndHoldOverTarget();
	await page.keyboard.press('Escape');
	await page.mouse.up();

	await expect(slot).toHaveCount(0);
	expect((await cardTitles(page)).slice(0, 2)).toEqual([first, second]);

	await pickUpAndHoldOverTarget();
	await page.mouse.up();

	await expect(slot).toHaveCount(0);
	await expect.poll(async () => (await cardTitles(page)).slice(0, 2)).toEqual([second, first]);
});

test('a widget a plugin describes as data is drawn by the kit; one for an inactive plugin is not', async ({ page }) => {
	await openAdmin(page, '?dashboard_category=overview');

	const widget = page.locator(`${ROOT} section`, { has: page.getByRole('heading', { name: 'E2E server facts' }) });

	await expect(widget).toBeVisible();
	await expect(widget.locator('[data-fd-component="declarative-widget"]')).toHaveAttribute('data-fd-variant', 'facts');
	await expect(widget.getByText('PHP version')).toBeVisible();
	await expect(widget.getByText(/^\d+\.\d+/)).toBeVisible();
	await expect(widget.getByRole('link', { name: /Site Health/ })).toBeVisible();

	await expect(page.getByRole('heading', { name: 'E2E inactive plugin' })).toHaveCount(0);
});

test('a card registered at runtime through the 2.0.0 JavaScript API appears', async ({ page }) => {
	await openAdmin(page, '?dashboard_category=overview');
	await expect(page.locator(`${ROOT} [data-fd-component="dashboard-card"]`).first()).toBeVisible();

	await page.evaluate(() => {
		(window as unknown as { flexifyDashboard: { dashboard: { registerCard: (card: unknown) => void } } }).flexifyDashboard.dashboard.registerCard({
			id: 'e2e-html-card',
			title: 'E2E HTML card',
			category: 'site',
			framework: 'html',
			component: '<p>Hello from an extension</p>',
			width: 4,
		});
	});

	await expect(page.getByRole('heading', { name: 'E2E HTML card' })).toBeVisible();
	await expect(page.getByText('Hello from an extension')).toBeVisible();
});
