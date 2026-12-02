import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wpSite } from './support/wp';

/**
 * Tools → Site Health: the status tests (the quick ones printed with the page, the slow ones run by
 * the browser) and the information about the site. Reads only; nothing to set up or put back.
 */

const ROOT = '#fd-site-health-page';

test('Status shows the tests by how serious they are, and finishes the slow ones', async ({ page }) => {
	// The slow tests make the server call WordPress.org and itself.
	test.slow();

	const errors = collectErrors(page);

	await openAdmin(page, 'site-health.php');
	await expect(page.getByRole('heading', { name: 'Site Health', level: 1 })).toBeVisible();

	const status = page.getByTestId('health-status');

	await expect(status.locator('[data-group="good"]')).toBeVisible();
	await expect(status.getByText(/Running the slower tests/)).toHaveCount(0, { timeout: 90_000 });
	await expect(page.getByTestId('health-verdict')).toHaveText(/Good|Should be improved/);

	// A test opens on what it means.
	const first = status.locator('[data-group="good"]').getByRole('button').first();

	await first.click();
	await expect(first).toHaveAttribute('aria-expanded', 'true');

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);

	// The totals were stored the way the native screen stores them, for the count in the admin menu.
	const stored = JSON.parse(String(wpSite<{ value: string }>('transient', 'health-check-site-status-result').value || '{}')) as Record<string, string>;
	const critical = await status.locator('[data-group="critical"]').count();

	expect(Number(stored.critical ?? 0) > 0).toBe(critical > 0);
});

test('Info lists what WordPress knows, searchable', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'site-health.php?tab=debug');

	const info = page.getByTestId('health-info');

	await expect(info.locator('[data-section="wp-core"]')).toBeVisible();
	await expect(info.getByRole('button', { name: 'Copy the site report' })).toBeEnabled();

	await info.getByRole('searchbox').fill('PHP version');
	await expect(info.locator('[data-section="wp-server"]')).toContainText('PHP version');
	await expect(info.locator('[data-section="wp-core"]')).toHaveCount(0);

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('the two views are page links, and the native screen stays one argument away', async ({ page }) => {
	await openAdmin(page, 'site-health.php');
	await page.locator(ROOT).getByRole('link', { name: 'Info' }).click();
	await expect(page).toHaveURL(/site-health\.php\?tab=debug/);
	await expect(page.getByTestId('health-info')).toBeVisible();

	await openAdmin(page, 'site-health.php?fd_classic=1');
	await expect(page.locator(ROOT)).toHaveCount(0);
	await expect(page.locator('.health-check-body')).toBeAttached();
});
