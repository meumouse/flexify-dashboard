import { expect, test } from '@playwright/test';
import { expectAccessible, expectNoHorizontalScroll } from './support/page';

/*
 * The frontend bar is built but not switched on: `App\Frontend`, which loads it, has never been
 * instantiated — not in 2.0.0 either — so turning it on would replace the WordPress toolbar on every
 * signed-in visitor's public pages. Whether to ship that is a product decision, open in the plan
 * (docs/planejamento-frontend-vue.md, Fase 7). The specs stay, ready for when it is switched on.
 */
test.skip(true, 'The frontend bar is not switched on (App\\Frontend is never instantiated).');

/**
 * The plugin's bar on the public site, for the signed-in administrator: it takes the place of the
 * WordPress toolbar, inside a shadow root (Playwright's CSS locators reach into open ones).
 */

const HOST = '#fd-frontend-bar';
const BAR = `${HOST} [data-fd-component="frontend-bar"]`;

test('the bar renders in place of the WordPress toolbar, accessible and within the width', async ({ page }) => {
	const crashes: string[] = [];

	// The theme's own console noise is not ours to judge; an exception is.
	page.on('pageerror', (error) => crashes.push(error.message));

	const response = await page.goto('/');

	expect(response?.status()).toBeLessThan(400);
	await expect(page.locator(BAR)).toBeVisible();
	await expect(page.locator('html')).toHaveClass(/fd-frontend-bar-ready/);
	await expect(page.locator('#wpadminbar')).toBeHidden();

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, HOST);
	expect(crashes).toEqual([]);
});

test('the account menu leads back into the admin', async ({ page }) => {
	await page.goto('/');
	await page.locator(BAR).getByRole('button', { name: /your account/ }).click();

	const dashboard = page.locator(HOST).getByRole('menuitem', { name: 'Dashboard' });

	await expect(dashboard).toBeVisible();
	await expect(dashboard).toHaveAttribute('href', /\/wp-admin\/$/);
	await expect(page.locator(HOST).getByRole('menuitem', { name: 'Log out' })).toBeVisible();
});

test('the colour scheme switch changes the bar and is remembered', async ({ page }) => {
	await page.goto('/');

	const toggle = page.locator(BAR).getByRole('button', { name: /Use the (dark|light) theme/ });
	const before = await toggle.getAttribute('aria-label');

	await toggle.click();
	await expect(page.locator(BAR).getByRole('button', { name: /Use the (dark|light) theme/ })).not.toHaveAttribute('aria-label', before ?? '');

	// Put it back, so the other specs start from the scheme they expect.
	await page.locator(BAR).getByRole('button', { name: /Use the (dark|light) theme/ }).click();
	await expect(page.locator(BAR).getByRole('button', { name: /Use the (dark|light) theme/ })).toHaveAttribute('aria-label', before ?? '');
});
