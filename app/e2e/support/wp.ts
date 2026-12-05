import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Root of the plugin, where `.env` lives. */
export const pluginRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

const fixtures = resolve(dirname(fileURLToPath(import.meta.url)), 'fixtures.php').replace(/\\/g, '/');

/** A cookie as `fixtures.php setup` prints it. */
export interface FixtureCookie {
	name: string;
	value: string;
	path: string;
	expires: number;
}

/** What `fixtures.php setup` prints. */
export interface Fixture {
	home: string;
	admin: string;
	user: { id: number; login: string };
	cookies: FixtureCookie[];
	woo: boolean;
}

/** Load the plugin `.env` (FLEXIFY_DASHBOARD_WP_CLI). */
export async function loadPluginEnv(): Promise<void> {
	const module = (await import(pathToFileURL(resolve(pluginRoot, 'scripts/env.mjs')).href)) as { loadEnv: (root: string) => void };

	module.loadEnv(pluginRoot);
}

/**
 * Run a fixtures command through WP-CLI and return the JSON it prints.
 *
 * WP-CLI and the plugins it loads may print notices before the answer, so the answer is the
 * last line that starts with `{`.
 *
 * @param args Command and arguments: `setup`, `woo on|off`, `teardown`.
 */
export function wp<T = Record<string, unknown>>(...args: string[]): T {
	return run<T>(fixtures, args);
}

/**
 * Run a command of the WordPress screens' fixtures (`site.php`): `settings on|off`, `option <name>`.
 *
 * @param args Command and arguments.
 */
export function wpSite<T = Record<string, unknown>>(...args: string[]): T {
	return run<T>(fixtures.replace(/fixtures\.php$/, 'site.php'), args);
}

/**
 * Run a command of the subscription screens' fixtures (`subscriptions.php`): `data on|off`, `plugin on|off`.
 *
 * @param args Command and arguments.
 */
export function wpSubscriptions<T = Record<string, unknown>>(...args: string[]): T {
	return run<T>(fixtures.replace(/fixtures\.php$/, 'subscriptions.php'), args);
}

/**
 * Run a command of the PixelYourSite integration's fixtures (`pixelyoursite.php`): `data on|off`, `check`.
 *
 * @param args Command and arguments.
 */
export function wpPixelYourSite<T = Record<string, unknown>>(...args: string[]): T {
	return run<T>(fixtures.replace(/fixtures\.php$/, 'pixelyoursite.php'), args);
}

/**
 * Run a command of the Advanced Custom Fields integration's fixtures (`acf.php`): `data on|off`,
 * `check`, `value <object> <id> <field name>`.
 *
 * @param args Command and arguments.
 */
export function wpAcf<T = Record<string, unknown>>(...args: string[]): T {
	return run<T>(fixtures.replace(/fixtures\.php$/, 'acf.php'), args);
}

/**
 * Run a command of the SEO plugins integration's fixtures (`seo.php`): `plugin <id>|off`, `check`,
 * `stored <post|term> <id>`.
 *
 * @param args Command and arguments.
 */
export function wpSeo<T = Record<string, unknown>>(...args: string[]): T {
	return run<T>(fixtures.replace(/fixtures\.php$/, 'seo.php'), args);
}

function run<T>(file: string, args: string[]): T {
	const cli = process.env.FLEXIFY_DASHBOARD_WP_CLI;

	if (!cli) {
		throw new Error('Set FLEXIFY_DASHBOARD_WP_CLI in the plugin .env (see .env.example) to run the end-to-end tests.');
	}

	const result = spawnSync(`${cli} eval-file "${file}" ${args.map((arg) => `"${arg}"`).join(' ')}`, { shell: true, encoding: 'utf8' });
	const line = (result.stdout ?? '')
		.trim()
		.split(/\r?\n/)
		.filter((entry) => entry.startsWith('{'))
		.pop();

	if (result.status !== 0 || !line) {
		throw new Error(`WP-CLI failed (${args.join(' ')}): ${result.stderr || result.stdout}`);
	}

	return JSON.parse(line) as T;
}

/** The fixture written by the global setup. */
export function fixture(): Fixture {
	return JSON.parse(process.env.FD_E2E_FIXTURE ?? '{}') as Fixture;
}

/** Whether this pass of the suite runs with WooCommerce active (`FD_E2E_WOO`, on by default). */
export function wooActive(): boolean {
	return (process.env.FD_E2E_WOO ?? 'on') !== 'off';
}
