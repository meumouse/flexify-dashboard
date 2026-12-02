/**
 * Run the end-to-end suite twice: with WooCommerce active and without it.
 *
 * The panel manages stores first, but must work on a site without one, and the only way to know
 * is to run every screen both ways. WooCommerce is a site-wide switch, so the two passes run in
 * sequence; each one's global setup flips it and the teardown puts the site back.
 *
 * Arguments are passed through to Playwright: `npm run test:e2e -- smoke --project=phone`.
 * `FD_E2E_WOO=on|off` set in the environment runs a single pass.
 */

import { spawnSync } from 'node:child_process';

const passes = process.env.FD_E2E_WOO ? [process.env.FD_E2E_WOO] : ['on', 'off'];
const args = process.argv.slice(2);
let failed = false;

for (const woo of passes) {
	console.log(`\n▶ End-to-end pass with WooCommerce ${woo}\n`);

	const result = spawnSync('npx', ['playwright', 'test', ...args], {
		stdio: 'inherit',
		shell: true,
		env: { ...process.env, FD_E2E_WOO: woo },
	});

	failed ||= result.status !== 0;
}

process.exit(failed ? 1 : 0);
