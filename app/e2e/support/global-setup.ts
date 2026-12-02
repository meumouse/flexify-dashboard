import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadPluginEnv, wooActive, wp, type Fixture } from './wp';

/** Storage state (login cookies) of the test administrator, outside the repository. */
export const storageStatePath = join(tmpdir(), 'flexify-dashboard-e2e-state.json');

/**
 * Create the test administrator, put WooCommerce in the state this pass asks for and save the
 * login cookies for the browser. The global teardown puts the site back as it was.
 */
export default async function globalSetup(): Promise<void> {
	await loadPluginEnv();

	const data = wp<Fixture>('setup');
	const url = new URL(data.home);

	wp('woo', wooActive() ? 'on' : 'off');

	writeFileSync(
		storageStatePath,
		JSON.stringify({
			cookies: data.cookies.map((cookie) => ({
				...cookie,
				domain: url.hostname,
				httpOnly: true,
				secure: url.protocol === 'https:',
				sameSite: 'Lax',
			})),
			origins: [],
		}),
	);

	process.env.FD_E2E_FIXTURE = JSON.stringify(data);
	process.env.FD_E2E_BASE_URL = data.home;
}
