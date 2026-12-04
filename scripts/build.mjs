#!/usr/bin/env node

/**
 * Flexify Dashboard build pipeline.
 *
 * Produces the release package uploaded to the Modular Distribution Service (MDS):
 *   1. Build the Vue app (app/ -> app/dist/ via Vite).
 *   2. Install production PHP dependencies (admin/vendor via Composer, --no-dev).
 *   3. Regenerate languages/flexify-dashboard.pot from the PHP and Vue/TS sources and compile the
 *      maintained locales (.mo and the JSON of the script handles).
 *   4. Stage only the runtime files into release/flexify-dashboard/.
 *   5. Zip the staging dir into release/flexify-dashboard-<version>.zip.
 *
 * Usage:
 *   node scripts/build.mjs [flags]
 *
 * Flags:
 *   --skip-app          Reuse the existing app/dist.
 *   --skip-composer     Reuse the existing admin/vendor.
 *   --skip-translations Reuse the existing .pot and compiled locales.
 *   --no-install        Skip `npm ci` (one install at the root: app/ and languages/ are npm workspaces).
 *   --no-zip            Stage files without creating the .zip.
 */

import { spawnSync } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ZipArchive } from 'archiver';

import { loadEnv } from './env.mjs';
import { resolveVersion } from './version.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const slug = 'flexify-dashboard';

loadEnv(root);

const releaseDir = path.join(root, 'release');
const stagingDir = path.join(releaseDir, slug);

const argv = process.argv.slice(2);
const opts = {
	skipApp: argv.includes('--skip-app'),
	skipComposer: argv.includes('--skip-composer'),
	skipTranslations: argv.includes('--skip-translations'),
	install: !argv.includes('--no-install'),
	zip: !argv.includes('--no-zip'),
};

const log = (msg) => console.log(`\x1b[36m▶\x1b[0m ${msg}`);
const ok = (msg) => console.log(`\x1b[32m✓\x1b[0m ${msg}`);
const warn = (msg) => console.log(`\x1b[33m!\x1b[0m ${msg}`);

function run(command, args, cwd) {
	const printable = `${command} ${args.join(' ')}`;
	log(`${printable}  (in ${path.relative(root, cwd) || '.'})`);

	// shell:true lets Windows resolve npm.cmd / composer.bat from PATH.
	const result = spawnSync(command, args, { cwd, stdio: 'inherit', shell: true });

	if (result.status !== 0) {
		throw new Error(`Command failed (exit ${result.status}): ${printable}`);
	}
}

// Dev clutter that must never reach the package, wherever it sits.
const denyList = new Set(['node_modules', '.git', '.env', '.DS_Store', 'Thumbs.db', '.gitignore', '.gitattributes']);
const baseFilter = (src) => !denyList.has(path.basename(src));

// Development files of the MDS SDK: its agent docs and the server key generator never ship.
const isSdkDevFile = (src) => /[\\/]meumouse[\\/]mds-php-sdk[\\/](AGENTS\.md|CLAUDE\.md|bin)$/.test(src);

// Source maps help while developing; in the package they only double its size and expose the source.
const isSourceMap = (src) => src.endsWith('.map');

async function copyDir(rel, filter = baseFilter) {
	const source = path.join(root, rel);

	if (existsSync(source)) {
		await fs.cp(source, path.join(stagingDir, rel), { recursive: true, filter });
	}
}

async function copyFile(rel) {
	const source = path.join(root, rel);

	if (existsSync(source)) {
		const dest = path.join(stagingDir, rel);
		await fs.mkdir(path.dirname(dest), { recursive: true });
		await fs.copyFile(source, dest);
	}
}

function zipDirectory(sourceDir, outPath) {
	return new Promise((resolve, reject) => {
		const output = createWriteStream(outPath);
		const archive = new ZipArchive({ zlib: { level: 9 } });

		output.on('close', () => resolve(archive.pointer()));
		archive.on('warning', (err) => (err.code === 'ENOENT' ? null : reject(err)));
		archive.on('error', reject);
		archive.pipe(output);
		// WordPress expects everything nested under the plugin slug folder.
		archive.directory(sourceDir, slug);
		archive.finalize();
	});
}

function buildApp() {
	if (opts.skipApp) {
		log('Skipping the app build (--skip-app).');
		return;
	}

	// app/ is an npm workspace of the root package: one install, one lockfile, at the root.
	if (opts.install) {
		run('npm', ['ci'], root);
	}

	run('npm', ['run', 'build', '-w', 'app'], root);
	ok('App built (app/dist).');
}

function buildTranslations() {
	if (opts.skipTranslations) {
		log('Skipping translations (--skip-translations).');
		return;
	}

	run('npm', ['run', 'pot', '-w', 'languages'], root);
	run('npm', ['run', 'compile', '-w', 'languages'], root);
	ok('Translations regenerated and compiled (languages/).');
}

function installComposer() {
	if (opts.skipComposer) {
		log('Skipping Composer install (--skip-composer).');
		return;
	}

	run('composer', ['install', '--no-dev', '--optimize-autoloader', '--no-interaction', '--no-progress'], path.join(root, 'admin'));
	ok('Production PHP dependencies installed (admin/vendor).');
}

async function stage() {
	log('Staging runtime files...');

	await fs.rm(releaseDir, { recursive: true, force: true });
	await fs.mkdir(stagingDir, { recursive: true });

	if (!existsSync(path.join(root, 'LICENSE'))) {
		throw new Error('Required file "LICENSE" is missing from the package.');
	}

	// The PHP side reads the Vite manifest from here (Utility\Scripts::MANIFEST_PATH).
	if (!existsSync(path.join(root, 'app/dist/.vite/manifest.json'))) {
		throw new Error('app/dist is missing: build the app first (drop --skip-app).');
	}

	if (!existsSync(path.join(root, 'admin/vendor/autoload.php'))) {
		throw new Error('admin/vendor is missing: install the PHP dependencies first (drop --skip-composer).');
	}

	for (const file of [`${slug}.php`, 'README.md', 'CHANGELOG.md', 'LICENSE']) {
		await copyFile(file);
	}

	await copyDir('admin/src');
	await copyDir('admin/vendor', (src) => baseFilter(src) && !isSdkDevFile(src));
	await copyFile('admin/composer.json');
	await copyDir('assets');

	// Only the Vite build ships. The source of the minified bundle (app/src and the Vite/TS config)
	// lives in the repository.
	await copyDir('app/dist', (src) => baseFilter(src) && !isSourceMap(src));

	// MDS has no language packs: the compiled locales ship with the .pot.
	if (existsSync(path.join(root, 'languages'))) {
		for (const file of await fs.readdir(path.join(root, 'languages'))) {
			if (file.startsWith(slug) && /\.(pot|po|mo|l10n\.php|json)$/.test(file)) {
				await copyFile(`languages/${file}`);
			}
		}
	}

	ok(`Staged at ${path.relative(root, stagingDir)}.`);
}

async function packageZip(version) {
	if (!opts.zip) {
		log('Skipping zip (--no-zip).');
		return;
	}

	const zipPath = path.join(releaseDir, `${slug}-${version}.zip`);
	const megabytes = (await zipDirectory(stagingDir, zipPath)) / 1024 / 1024;

	ok(`ZIP created: ${path.relative(root, zipPath)} (${megabytes.toFixed(2)} MB)`);
}

async function main() {
	const version = await resolveVersion(root, slug, warn);
	console.log(`\n\x1b[1mBuilding ${slug} v${version}\x1b[0m\n`);

	buildApp();
	installComposer();
	buildTranslations();
	await stage();
	await packageZip(version);

	console.log('\n\x1b[32m\x1b[1mBuild complete.\x1b[0m\n');
}

main().catch((err) => {
	console.error(`\n\x1b[31m✗ Build failed:\x1b[0m ${err.message}\n`);
	process.exit(1);
});
