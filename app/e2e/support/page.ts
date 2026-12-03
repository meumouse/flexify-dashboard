import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/**
 * Checks every screen goes through, whatever it shows.
 */

/** Text WordPress prints instead of the page when PHP dies. */
const FATAL = /There has been a critical error|Fatal error|Parse error/i;

/**
 * Open an admin screen and fail early on what makes every later assertion meaningless: an HTTP
 * error or a PHP fatal in the body.
 *
 * @param page Playwright page.
 * @param path Path under `/wp-admin/`, e.g. `index.php` or `admin.php?page=x`.
 */
export async function openAdmin(page: Page, path = ''): Promise<void> {
	const response = await page.goto(`/wp-admin/${path}`);

	expect(response?.status(), `HTTP status of /wp-admin/${path}`).toBeLessThan(400);
	await expect(page.locator('body')).not.toContainText(FATAL);
}

/**
 * Collect the errors the page logs or throws, to assert on at the end of a test.
 *
 * @param page Playwright page, before navigation.
 */
export function collectErrors(page: Page): string[] {
	const errors: string[] = [];

	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') {
			errors.push(message.text());
		}
	});

	return errors;
}

/**
 * No horizontal scroll: content that does not fit is cut off on a phone, and the user cannot
 * reach it (AGENTS.md, responsiveness).
 */
export async function expectNoHorizontalScroll(page: Page): Promise<void> {
	const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

	expect(overflow, 'horizontal overflow in pixels').toBeLessThanOrEqual(1);
}

/**
 * No WCAG A/AA violation inside a part of the page we draw.
 *
 * @param page Playwright page.
 * @param selector What to analyse. WordPress's own markup is outside our control, so the
 *                 analysis is limited to our mount point.
 */
export async function expectAccessible(page: Page, selector: string): Promise<void> {
	// A dialog or a drawer fades in: checked while its opacity is still on the way up, its text is a
	// blend of its colour and the backdrop's, and the contrast check fails on what nobody ever sees.
	// Animations that never end (a spinner) are not waited for.
	await page.evaluate(() =>
		Promise.all(
			document
				.getAnimations()
				.filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
				.map((animation) => animation.finished.catch(() => undefined)),
		),
	);

	const results = await new AxeBuilder({ page }).include(selector).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();

	expect(
		results.violations.map(({ id, help, nodes }) => `${id}: ${help} (${nodes.length}) → ${nodes.slice(0, 4).map((node) => node.target.join(' ')).join(' | ')}`),
		'axe violations',
	).toEqual([]);
}
