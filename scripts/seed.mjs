/**
 * Create or delete the demo data of the development site (`scripts/seed.php`), through the WP-CLI
 * command the end-to-end tests already use (`FLEXIFY_DASHBOARD_WP_CLI`, in `.env`).
 *
 *   npm run seed          # create (deleting what an earlier run created)
 *   npm run seed -- off   # delete
 */

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadEnv } from './env.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

loadEnv(root);

const cli = process.env.FLEXIFY_DASHBOARD_WP_CLI;
const mode = process.argv[2] ?? 'on';

if (!cli) {
	console.error('Set FLEXIFY_DASHBOARD_WP_CLI in the plugin .env (see .env.example) to seed the site.');
	process.exit(1);
}

// The mode goes into a shell command: only the two known words get there.
if (mode !== 'on' && mode !== 'off') {
	console.error('Use "npm run seed" to create the demo data or "npm run seed -- off" to delete it.');
	process.exit(1);
}

const file = path.join(root, 'scripts/seed.php').replace(/\\/g, '/');
const result = spawnSync(`${cli} eval-file "${file}" ${mode}`, { shell: true, stdio: 'inherit' });

process.exit(result.status ?? 1);
