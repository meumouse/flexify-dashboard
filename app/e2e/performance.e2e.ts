import { expect, test, type Page } from '@playwright/test';
import { openAdmin } from './support/page';
import { wooActive, wp } from './support/wp';

/**
 * Core Web Vitals of the two busiest screens, the dashboard and the orders list, measured in the
 * page with `PerformanceObserver`.
 *
 * The test site is a local one under a test run, so the server's own time is noise: what is held
 * is what the app adds after the first byte (largest paint minus time to first byte), the layout
 * shifts, and how long a tab change keeps the page from painting.
 */

/** Milliseconds between the first byte and the largest paint. */
const RENDER_BUDGET = 2000;

/** Google's "good" cumulative layout shift. */
const CLS_BUDGET = 0.1;

/** Google's "good" interaction to next paint, in milliseconds. */
const INTERACTION_BUDGET = 200;

interface Vitals {
	render: number;
	cls: number;
	interaction: number;
}

/** Start observing before anything loads; the page keeps the running values on `window`. */
async function observe(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const vitals = { lcp: 0, cls: 0, interaction: 0 };

		(window as unknown as { __fdVitals: typeof vitals }).__fdVitals = vitals;

		new PerformanceObserver((list) => {
			list.getEntries().forEach((entry) => (vitals.lcp = Math.max(vitals.lcp, entry.startTime)));
		}).observe({ type: 'largest-contentful-paint', buffered: true });

		new PerformanceObserver((list) => {
			list.getEntries().forEach((entry) => {
				const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean };

				if (!shift.hadRecentInput) {
					vitals.cls += shift.value;
				}
			});
		}).observe({ type: 'layout-shift', buffered: true });

		new PerformanceObserver((list) => {
			list.getEntries().forEach((entry) => {
				if ((entry as PerformanceEntry & { interactionId?: number }).interactionId) {
					vitals.interaction = Math.max(vitals.interaction, entry.duration);
				}
			});
		}).observe({ type: 'event', buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
	});
}

async function read(page: Page): Promise<Vitals> {
	// Let the last paints and observer callbacks land.
	await page.waitForTimeout(500);

	return page.evaluate(() => {
		const { lcp, cls, interaction } = (window as unknown as { __fdVitals: { lcp: number; cls: number; interaction: number } }).__fdVitals;
		const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];

		return { render: lcp - (navigation?.responseStart ?? 0), cls, interaction };
	});
}

/** Open the screen, wait for it, change tab once, and hold the three measures to their budgets. */
async function measure(page: Page, path: string, root: string, ready: () => Promise<void>): Promise<void> {
	await observe(page);
	await openAdmin(page, path);
	await ready();

	// Pinned by id: a "not selected" locator would move on to the next tab once this one is selected.
	const id = await page.locator(root).getByRole('tab', { selected: false }).first().getAttribute('id');
	const tab = page.locator(`[id="${id}"]`);

	await tab.click();
	await expect(tab).toHaveAttribute('aria-selected', 'true');

	const vitals = await read(page);

	test.info().annotations.push({ type: 'vitals', description: JSON.stringify(vitals) });

	expect(vitals.render, 'largest paint after the first byte (ms)').toBeLessThanOrEqual(RENDER_BUDGET);
	expect(vitals.cls, 'cumulative layout shift').toBeLessThanOrEqual(CLS_BUDGET);
	expect(vitals.interaction, 'tab change to next paint (ms)').toBeLessThanOrEqual(INTERACTION_BUDGET);
}

test('the dashboard paints, holds still and answers a tab change within budget', async ({ page }) => {
	const root = '#fd-dashboard-page';

	await measure(page, '?dashboard_category=overview', root, async () => {
		await expect(page.locator(`${root} [data-fd-component="dashboard-card"]`).first()).toBeVisible();
	});
});

test.describe('with WooCommerce', () => {
	test.skip(!wooActive(), 'WooCommerce is off in this pass');

	let ordersPath = '';

	test.beforeAll(() => {
		ordersPath = wp<{ paths: { orders: string } }>('woo-data', 'on').paths.orders;
	});

	test.afterAll(() => {
		wp('woo-data', 'off');
	});

	test('the orders list paints, holds still and answers a tab change within budget', async ({ page }) => {
		const root = '#fd-orders-page';

		await measure(page, ordersPath, root, async () => {
			await expect(page.getByRole('heading', { name: 'Orders', level: 1 })).toBeVisible();
			await expect(page.locator(root).getByRole('tab').first()).toBeVisible();
		});
	});
});
