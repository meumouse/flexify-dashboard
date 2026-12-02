import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wp } from './support/wp';

/**
 * The widgets Flexify draws for the MeuMouse sibling plugins (`Widgets\Integrations`). None of those
 * plugins is on the test site: a must-use stand-in reports them active, gives the administrator their
 * capabilities and answers their routes with no data (`fixtures.php integrations`). That proves each
 * definition is valid and drawn, and that none shows up while its plugin is missing; what the plugins
 * really answer is theirs to test.
 */

const ROOT = '#fd-dashboard-page';

/** What the registry let through, out of every built-in definition. */
type Check = { defined: string[]; shown: string[] };

/** A widget as the page prints it in `#fd-dashboard-widgets`. */
type Printed = { id: string; title: string; category: string };

/** The integration widgets the dashboard page printed. */
async function printedIntegrations(page: Page, defined: string[]): Promise<Printed[]> {
	const printed = await page.evaluate(() => JSON.parse(document.getElementById('fd-dashboard-widgets')?.textContent || '[]') as Printed[]);

	return printed.filter((widget) => defined.includes(widget.id));
}

test.beforeEach(async ({ page }) => {
	// Every test starts from the default layout, with no card hidden.
	await page.addInitScript(() => {
		localStorage.removeItem('flexify-dashboard:dashboard-layout:v1');
		localStorage.removeItem('flexify-dashboard:dashboard-visibility:v2');
	});
});

test('without the sibling plugins no integration widget is registered or printed', async ({ page }) => {
	const check = wp<Check>('integrations', 'check');

	expect(check.defined.length).toBeGreaterThan(0);
	expect(check.shown).toEqual([]);

	await openAdmin(page, '');
	await expect(page.locator(ROOT)).toBeVisible();
	expect(await printedIntegrations(page, check.defined)).toEqual([]);
});

test.describe('with the sibling plugins', () => {
	let check: Check;

	test.beforeAll(() => {
		wp('integrations', 'on');
		check = wp<Check>('integrations', 'check');
	});

	test.afterAll(() => {
		wp('integrations', 'off');
	});

	test('every built-in definition passes the registry', () => {
		expect([...check.shown].sort()).toEqual([...check.defined].sort());
	});

	for (const category of ['overview', 'ecommerce']) {
		test(`the ${category} integration widgets are drawn without errors, accessible and within the width`, async ({ page }) => {
			const errors = collectErrors(page);

			await openAdmin(page, `?dashboard_category=${category}`);
			await expect(page.locator(ROOT)).toBeVisible();

			const widgets = (await printedIntegrations(page, check.defined)).filter((widget) => widget.category === category);

			expect(widgets.length).toBeGreaterThan(0);

			for (const widget of widgets) {
				const card = page.locator(`${ROOT} section`, { has: page.getByRole('heading', { name: widget.title, exact: true }) });

				await card.scrollIntoViewIfNeeded();
				await expect(card, widget.id).toBeVisible();
				// The stand-in answers with no data: each widget settles on its empty state, never on an error.
				await expect(card.locator('[data-fd-component="declarative-widget"]'), widget.id).toBeVisible();
				await expect(card.locator('[data-fd-component="declarative-widget"] [data-fd-component="notice"]'), widget.id).toHaveCount(0);
			}

			await expectNoHorizontalScroll(page);
			await expectAccessible(page, ROOT);
			expect(errors).toEqual([]);
		});
	}
});
