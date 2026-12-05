import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wp } from './support/wp';

/**
 * WooCommerce → Status and the REST API keys and webhooks (Vue): the system report, the tools, a log
 * file, a scheduled action canceled, a key generated (its secret shown once) and revoked, a webhook
 * added and deleted. The fixture writes the log line and schedules the action.
 */

const STATUS = 'admin.php?page=wc-status';
const ADVANCED = 'admin.php?page=wc-settings&tab=advanced';

test.describe('with WooCommerce', () => {
	test.skip(!wooActive(), 'WooCommerce is off in this pass');
	test.describe.configure({ mode: 'serial' });

	test.beforeAll(() => {
		wp('status-data', 'on');
	});

	test.afterAll(() => {
		wp('status-data', 'off');
	});

	test('the system report renders, accessible and within the width', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, STATUS);
		await expect(page.getByRole('heading', { name: 'System status', level: 1 })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Copy for support' })).toBeVisible();
		await expect(page.locator('#fd-status-page').getByText('WooCommerce version')).toBeVisible();

		await expectNoHorizontalScroll(page);
		await expectAccessible(page, '#fd-status-page');
		expect(errors).toEqual([]);
	});

	test('a tool runs after a confirmation', async ({ page }) => {
		await openAdmin(page, `${STATUS}&tab=tools`);
		await expect(page).toHaveURL(/#\/tools/);

		const tool = page.getByRole('list', { name: 'Tools' }).getByRole('listitem').filter({ hasText: 'WooCommerce transients' });

		await tool.getByRole('button').click();
		await page.getByRole('dialog').getByRole('button', { name: 'Clear transients' }).click();
		await expect(page.getByText(/transients cleared/i)).toBeVisible();
	});

	test('a log file is read', async ({ page }) => {
		await openAdmin(page, `${STATUS}&tab=logs`);
		await page.locator('#fd-status-page').getByRole('button', { name: 'e2e-flexify' }).filter({ visible: true }).first().click();
		await expect(page.getByRole('dialog').getByText('E2E log line')).toBeVisible();
		await expectAccessible(page, '#fd-status-page');
	});

	test('a log file is downloaded whole', async ({ page }) => {
		await openAdmin(page, `${STATUS}&tab=logs`);

		const saved = page.waitForEvent('download');

		await page.locator('#fd-status-page').getByRole('button', { name: /^Download e2e-flexify/ }).filter({ visible: true }).first().click();

		const file = await saved;
		const stream = await file.createReadStream();
		let content = '';

		for await (const chunk of stream) {
			content += chunk;
		}

		expect(file.suggestedFilename()).toMatch(/^e2e-flexify-.*\.log$/);
		expect(content).toContain('E2E log line');
		await expectNoHorizontalScroll(page);
	});

	test('a logged fatal error waits in the notifications until it is dismissed', async ({ page }) => {
		await openAdmin(page, STATUS);

		const bell = page.getByTestId('notifications-button');

		await expect(bell).toHaveAccessibleName(/Notifications: /);
		await bell.click();

		const errors = page.locator('[data-fd-component="fatal-errors"]');

		// Logged twice by the fixture: one entry, counted, with where it was thrown apart from the message.
		await expect(errors.getByText('Uncaught Exception: E2E fatal error', { exact: true })).toBeVisible();
		await expect(errors.getByText('wp-content/plugins/e2e-broken/broken.php:12')).toBeVisible();
		await expect(errors.getByText('2 times')).toBeVisible();
		await expect(errors.getByRole('link', { name: 'Open the logs' })).toHaveAttribute('href', /page=wc-status&tab=logs/);

		await expectNoHorizontalScroll(page);
		await expectAccessible(page, '[data-fd-component="notifications"]');

		await errors.getByRole('button', { name: 'Dismiss all' }).click();
		await expect(errors).toHaveCount(0);

		// Dismissed on the server, not only in this view.
		await openAdmin(page, STATUS);
		await page.getByTestId('notifications-button').click();
		await expect(page.locator('[data-fd-component="notifications"]')).toBeVisible();
		await expect(page.locator('[data-fd-component="fatal-errors"]')).toHaveCount(0);
	});

	test('a scheduled action is found and canceled', async ({ page }) => {
		await openAdmin(page, `${STATUS}&tab=action-scheduler`);
		await page.getByRole('searchbox', { name: 'Search actions' }).fill('flexify_e2e_action');
		// Named after the hook, so the click can only reach the fixture's action.
		await page.getByRole('button', { name: 'Cancel flexify_e2e_action' }).filter({ visible: true }).first().click();
		await expect(page.getByText('flexify_e2e_action was canceled')).toBeVisible();
	});

	test('an API key is generated once and revoked', async ({ page }) => {
		await openAdmin(page, `${ADVANCED}&section=keys`);
		await page.getByRole('button', { name: 'Add key' }).click();
		await page.getByRole('dialog').getByLabel('Description').fill('E2E chave');
		await page.getByRole('dialog').getByRole('button', { name: 'Generate key' }).click();

		const created = page.getByRole('dialog', { name: 'Key created' });

		await expect(created.getByText(/^ck_/)).toBeVisible();
		await created.getByRole('button', { name: 'Done' }).click();

		await page.getByRole('button', { name: 'Revoke E2E chave' }).filter({ visible: true }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Revoke' }).click();
		await expect(page.getByText('Key revoked')).toBeVisible();
	});

	test('a webhook is added and deleted', async ({ page }) => {
		await openAdmin(page, `${ADVANCED}&section=webhooks`);
		await page.getByRole('button', { name: 'Add webhook' }).first().click();
		await page.getByRole('dialog').getByLabel('Name').fill('E2E gancho');
		await page.getByRole('dialog').getByLabel('Delivery URL').fill('https://example.test/hook');
		await page.getByRole('dialog').getByRole('button', { name: 'Add webhook' }).click();
		await expect(page.getByText('Webhook created')).toBeVisible();

		await page.getByRole('button', { name: 'Delete E2E gancho' }).filter({ visible: true }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
		await expect(page.getByText('Webhook deleted')).toBeVisible();
		await expectNoHorizontalScroll(page);
	});
});
