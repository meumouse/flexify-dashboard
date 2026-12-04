/**
 * Single source of truth for "what version is this release?".
 *
 * Four declarations have to agree. WordPress compares the plugin header with the version the MDS
 * update check reports to decide an update exists, and FLEXIFY_DASHBOARD_VERSION busts the cache of
 * every asset the plugin enqueues. When those drift, the installed plugin reports one version while
 * the package carries another, and the update either never surfaces or ships stale assets.
 *
 * The build gates on this, so a mismatched package is never produced.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Read the version from every place that declares it.
 *
 * @param {string} root Plugin root directory.
 * @param {string} slug Plugin slug (the main PHP file is <slug>.php).
 * @returns {Promise<Record<string, string|undefined>>} Source label => version.
 */
export async function readVersionSources(root, slug) {
	const pluginFile = await fs.readFile(path.join(root, `${slug}.php`), 'utf8');
	const readJson = async (file) => JSON.parse(await fs.readFile(path.join(root, file), 'utf8'));

	return {
		[`${slug}.php (header)`]: pluginFile.match(/^\s*\*\s*Version:\s*(.+)$/m)?.[1].trim(),
		[`${slug}.php (FLEXIFY_DASHBOARD_VERSION)`]: pluginFile.match(/define\(\s*'FLEXIFY_DASHBOARD_VERSION',\s*'([^']+)'/)?.[1],
		'package.json': (await readJson('package.json')).version,
		'app/package.json': (await readJson('app/package.json')).version,
	};
}

/**
 * Resolve the release version, throwing when the declarations disagree.
 *
 * @param {string} root Plugin root directory.
 * @param {string} slug Plugin slug.
 * @param {(msg: string) => void} [onWarning] Called for non-fatal problems.
 * @returns {Promise<string>} The agreed version.
 */
export async function resolveVersion(root, slug, onWarning = () => {}) {
	const sources = await readVersionSources(root, slug);
	const missing = Object.entries(sources).filter(([, value]) => !value);

	if (missing.length > 0) {
		throw new Error(`Could not read a version from: ${missing.map(([key]) => key).join(', ')}.`);
	}

	if (new Set(Object.values(sources)).size > 1) {
		const detail = Object.entries(sources)
			.map(([key, value]) => `    ${key.padEnd(48)} ${value}`)
			.join('\n');

		throw new Error(`Version mismatch — align these before releasing:\n${detail}`);
	}

	const version = sources['package.json'];
	const changelog = await fs.readFile(path.join(root, 'CHANGELOG.md'), 'utf8');

	// A release whose changelog stops at the previous version tells users nothing
	// about what changed. Worth flagging, but the package still installs.
	if (!new RegExp(`^Versão ${version.replace(/\./g, '\\.')}\\b`, 'm').test(changelog)) {
		onWarning(`CHANGELOG.md has no "Versão ${version}" entry.`);
	}

	return version;
}
