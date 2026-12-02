import { rmSync } from 'node:fs';
import { storageStatePath } from './global-setup';
import { loadPluginEnv, wp } from './wp';

/** Delete the test administrator, restore the plugin options and the WooCommerce state. */
export default async function globalTeardown(): Promise<void> {
	await loadPluginEnv();
	wp('teardown');
	rmSync(storageStatePath, { force: true });
}
