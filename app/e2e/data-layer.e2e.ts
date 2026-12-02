import { expect, test } from '@playwright/test';
import { openAdmin } from './support/page';

/**
 * The data layer every screen stands on, exercised on the showcase page: the session comes from the
 * page itself, REST requests carry the user's nonce and are only made when asked for, and a
 * confirmation is a promise the screen awaits.
 */

const PAGE = 'admin.php?page=flexify-dashboard-design-system';

test('the session comes from the page, and data is fetched only when asked for', async ({ page }) => {
	const postRequests: string[] = [];

	page.on('request', (request) => {
		if (/\/wp-json\/wp\/v2\/posts/.test(request.url())) {
			postRequests.push(request.url());
		}
	});

	await openAdmin(page, PAGE);

	await expect(page.getByTestId('session-user')).toContainText('E2E Admin');
	await expect(page.getByTestId('session-user')).toContainText('can manage the site');
	expect(postRequests).toEqual([]);

	const response = page.waitForResponse(/\/wp-json\/wp\/v2\/posts/);

	await page.getByRole('button', { name: 'Load the latest posts' }).click();
	expect((await response).status()).toBe(200);

	await expect(page.getByTestId('latest-posts')).toContainText('posts in total');
	expect(postRequests).toHaveLength(1);
});

/*
 * wp_print_script_tag() escapes attributes itself; the PHP once escaped them too, and every JSON
 * attribute reached the browser as `&quot;…` text that failed to parse — silently, since the reader
 * falls back to defaults. This keeps that from coming back.
 */
test('the JSON attributes of the boot script tag parse', async ({ page }) => {
	await openAdmin(page, PAGE);

	const broken = await page.evaluate(() => {
		const tag = document.getElementById('fd-script');
		// `user-allcaps` is not here: the reader removes it from the page once read.
		const names = ['current-user', 'user-roles', 'flexify-dashboard-settings', 'post_types', 'active-plugins'];

		return names.filter((name) => {
			try {
				JSON.parse(tag?.getAttribute(name) ?? '');

				return false;
			} catch {
				return true;
			}
		});
	});

	expect(broken).toEqual([]);
});

test('a destructive confirmation focuses the safe action and settles either way', async ({ page }) => {
	await openAdmin(page, PAGE);

	const remove = page.getByRole('button', { name: 'Delete order' });
	const dialog = page.getByRole('dialog', { name: 'Delete this order?' });

	await remove.scrollIntoViewIfNeeded();
	await remove.click();
	await expect(dialog).toBeVisible();
	await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();

	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(page.getByText('Order deleted.')).toHaveCount(0);

	await remove.click();
	await dialog.getByRole('button', { name: 'Delete' }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByText('Order deleted.')).toBeVisible();
});
