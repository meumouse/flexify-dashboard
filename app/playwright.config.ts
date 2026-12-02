import { defineConfig } from '@playwright/test';
import { storageStatePath } from './e2e/support/global-setup';

/**
 * End-to-end tests against the development site, reached through WP-CLI (FLEXIFY_DASHBOARD_WP_CLI
 * in the plugin .env). One worker: the setup changes site-wide state (WooCommerce on or off).
 * The installed Chrome is used, so no browser download is needed.
 *
 * `npm run test:e2e` runs this suite twice (e2e/run.mjs), with and without WooCommerce; a
 * single pass is `FD_E2E_WOO=off npx playwright test`.
 *
 * The three projects are the three widths every screen is checked at (AGENTS.md).
 */
export default defineConfig({
	testDir: './e2e',
	testMatch: '**/*.e2e.ts',
	fullyParallel: false,
	workers: 1,
	/*
	 * One more try. Local's PHP on Windows recycles its processes under this load, and nginx answers
	 * 502 ("no live upstreams") until one is back. A test that only passes on the retry is reported
	 * as flaky, not hidden: look at those before blaming the site.
	 */
	retries: 1,
	timeout: 45_000,
	expect: { timeout: 10_000 },
	reporter: [['list']],
	globalSetup: './e2e/support/global-setup.ts',
	globalTeardown: './e2e/support/global-teardown.ts',
	use: {
		// The Local site of this plugin. Another site: set FD_E2E_BASE_URL to its home URL.
		baseURL: process.env.FD_E2E_BASE_URL ?? 'https://flexify-dashboard.local',
		channel: 'chrome',
		storageState: storageStatePath,
		ignoreHTTPSErrors: true,
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
	},
	outputDir: './e2e/.results',
	projects: [
		{ name: 'phone', use: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
		{ name: 'tablet', use: { viewport: { width: 768, height: 1024 }, hasTouch: true } },
		{ name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
	],
});
