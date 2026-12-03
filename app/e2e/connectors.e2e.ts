import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wpSite } from './support/wp';

/**
 * Settings → Connectors: the AI providers WordPress registers and the services plugins add, each
 * with its plugin and its credentials.
 *
 * `connectors on` registers three services the way a plugin would — one with an API key, one with an
 * application password, one whose key is a constant — and forgets what an earlier test stored;
 * `connectors off` removes them. None is an AI provider: WordPress checks those keys with the
 * provider, and nothing here may depend on somebody's account. No plugin is installed either.
 */

const ROOT = '#fd-connectors-page';

test.beforeEach(() => {
	wpSite('connectors', 'on');
});

test.afterAll(() => {
	wpSite('connectors', 'off');
});

const card = (page: Page, id: string) => page.locator(`${ROOT} [data-connector="${id}"]`);
const stored = (name: string) => wpSite<{ value: unknown }>('option', name).value;

test('the connectors render in their groups, accessible and within the width', async ({ page }) => {
	const errors = collectErrors(page);

	await openAdmin(page, 'options-connectors.php');
	await expect(page.getByRole('heading', { name: 'Connectors', level: 1 })).toBeVisible();

	// What WordPress registers by itself, and what the plugin added.
	await expect(page.getByTestId('connectors-ai').locator('[data-connector="anthropic"]')).toBeVisible();
	await expect(page.getByTestId('connectors-other').locator('[data-connector]')).toHaveCount(3);

	// The providers WordPress registers carry their logo before their plugin is installed; a service
	// that registered none gets the plug.
	for (const provider of ['anthropic', 'google', 'openai']) {
		await expect(card(page, provider).getByTestId('connector-logo')).toHaveAttribute('data-logo', provider);
		await expect(card(page, provider).locator('[data-testid="connector-logo"] svg')).toBeVisible();
	}

	await expect(card(page, 'fd-e2e-service').getByTestId('connector-logo')).toHaveAttribute('data-logo', 'default');

	// A key set in wp-config.php is said to be there, and offers nothing to change.
	const fixed = card(page, 'fd-e2e-fixed');

	await expect(fixed).toHaveAttribute('data-step', 'external');
	await expect(fixed).toContainText('wp-config.php');
	await expect(fixed.getByRole('button')).toHaveCount(0);

	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('an API key is stored, shown only by its end, and removed', async ({ page }) => {
	const key = 'e2e-key-0123456789-wxyz';
	const service = card(page, 'fd-e2e-service');

	await openAdmin(page, 'options-connectors.php');
	await service.getByRole('button', { name: 'Set up E2E Service' }).click();

	// The open form is checked too: it is what people fill.
	await expectAccessible(page, ROOT);
	await expect(service.getByRole('button', { name: 'Connect', exact: true })).toBeDisabled();

	await service.getByLabel('API key').fill(key);
	await service.getByRole('button', { name: 'Connect', exact: true }).click();

	await expect(page.getByText('E2E Service connected')).toBeVisible();
	await expect(service).toHaveAttribute('data-step', 'connected');
	await expect(service.getByTestId('connector-hint')).toHaveText(/wxyz$/);
	await expect(page.locator(ROOT)).not.toContainText(key);
	expect(stored('fd_e2e_service_api_key')).toBe(key);

	// It is still connected for the next visit, and the page that prints it carries no key.
	await page.reload();
	await expect(service).toHaveAttribute('data-step', 'connected');
	expect(await page.content()).not.toContain(key);

	await service.getByRole('button', { name: 'Disconnect E2E Service' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Disconnect', exact: true }).click();

	await expect(page.getByText('E2E Service disconnected')).toBeVisible();
	await expect(service).toHaveAttribute('data-step', 'connect');
	expect(stored('fd_e2e_service_api_key')).toBe('');
});

test('an application password is stored with its user name', async ({ page }) => {
	const site = card(page, 'fd-e2e-site');

	await openAdmin(page, 'options-connectors.php');
	await site.getByRole('button', { name: 'Set up E2E Site' }).click();
	await site.getByLabel('User name').fill('e2e-user');
	await site.getByLabel('Application password').fill('abcd efgh ijkl mnop');
	await site.getByRole('button', { name: 'Connect', exact: true }).click();

	await expect(page.getByText('E2E Site connected')).toBeVisible();
	await expect(site).toHaveAttribute('data-step', 'connected');
	await expect(site.getByTestId('connector-hint')).toHaveText('e2e-user');
	await expect(page.locator(ROOT)).not.toContainText('abcd efgh');
	expect(stored('fd_e2e_site_credentials')).toEqual({ username: 'e2e-user', password: 'abcd efgh ijkl mnop' });
});

test('the native connectors screen stays one argument away', async ({ page }) => {
	await openAdmin(page, 'options-connectors.php?fd_classic=1');

	await expect(page.locator(ROOT)).toHaveCount(0);
	await expect(page.locator('#options-connectors-wp-admin-app')).toBeAttached();
});
