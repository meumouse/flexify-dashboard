import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';

/**
 * Dashboard → Updates. The first spec reads the site as it is; the others answer the routes with
 * stubs, so the screen is exercised with updates waiting and nothing on the site is updated.
 */

const ROOT = '#fd-updates-page';

const waiting = {
	core: { current: '7.1.5', latest: '7.2', locale: 'en_US', auto_major: false, auto_fixed: false },
	plugins: [
		{ file: 'fd-e2e-a/fd-e2e-a.php', slug: 'fd-e2e-a', name: 'E2E Plugin A', version: '1.0', new_version: '2.0', has_package: true },
		{ file: 'fd-e2e-b/fd-e2e-b.php', slug: 'fd-e2e-b', name: 'E2E Plugin B', version: '1.0', new_version: '1.1', has_package: false },
	],
	themes: [{ stylesheet: 'fd-e2e-theme', name: 'E2E Theme', version: '1.0', new_version: '1.2', has_package: true }],
	translations: 0,
	last_checked: '2026-12-02T10:00:00',
	direct: true,
	can: { core: true, plugins: true, themes: true, translations: true },
};

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

/** Answer the list with updates waiting, and each update with what the spec decides. */
async function stub(page: Page, calls: string[]): Promise<void> {
	await page.route(/flexify-dashboard\/v1\/updates(\?|$)/, (route) => route.fulfill(json(waiting)));
	await page.route(/flexify-dashboard\/v1\/plugin\/update\//, (route) => {
		calls.push(new URL(route.request().url()).pathname.split('/v1/')[1]!);

		return route.fulfill(json({ success: true }));
	});
	await page.route(/flexify-dashboard\/v1\/themes\/[^/]+\/update/, (route) => {
		calls.push(new URL(route.request().url()).pathname.split('/v1/')[1]!);

		return route.fulfill(json({ code: 'fd_e2e', message: 'The package could not be installed.', data: { status: 500 } }, 500));
	});
}

test('the screen renders what the site has, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'update-core.php');
	await expect(page.getByRole('heading', { name: 'Updates', level: 1 })).toBeVisible();
	await expect(page.getByTestId('updates-core')).toContainText('Version');

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('picked updates run one after the other, and each says how it went', async ({ page }) => {
	const calls: string[] = [];

	await stub(page, calls);
	await openAdmin(page, 'update-core.php');

	const tasks = page.getByTestId('updates-tasks');

	await expect(tasks.locator('[data-task]')).toHaveCount(3);
	// An extension WordPress cannot download is listed, with the reason, and cannot be picked.
	await expect(tasks.locator('[data-task="plugin:fd-e2e-b/fd-e2e-b.php"]')).toContainText('licence');
	await expect(tasks.locator('[data-task="plugin:fd-e2e-b/fd-e2e-b.php"]').getByRole('checkbox')).toHaveCount(0);

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);

	await tasks.getByRole('button', { name: 'Update 2 selected' }).click();

	await expect(page.getByText('1 update failed.')).toBeVisible();
	expect(calls).toEqual(['plugin/update/fd-e2e-a', 'themes/fd-e2e-theme/update']);
});

test('updating WordPress asks first, and cancelling changes nothing', async ({ page }) => {
	const calls: string[] = [];

	await stub(page, calls);
	await page.route(/flexify-dashboard\/v1\/updates\/core$/, (route) => {
		calls.push('updates/core');

		return route.fulfill(json({ updated: true, version: '7.2' }));
	});
	await openAdmin(page, 'update-core.php');

	await page.getByTestId('updates-core').getByRole('button', { name: 'Update to 7.2' }).click();

	const dialog = page.getByRole('dialog');

	await expect(dialog).toContainText('Make a backup first');
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(dialog).toHaveCount(0);

	expect(calls).toEqual([]);
});

test('the native screen stays one argument away', async ({ page }) => {
	await openAdmin(page, 'update-core.php?fd_classic=1');

	await expect(page.locator(ROOT)).toHaveCount(0);
	await expect(page.locator('#wpbody-content .wrap').first()).toBeAttached();
});
