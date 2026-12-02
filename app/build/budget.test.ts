import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { entries } from './entries';

/**
 * What each admin screen downloads before it can draw, read from the Vite manifest of the last
 * build. `npm run check` builds before it tests, so this reads the build it just made; with no
 * build at all it is skipped.
 *
 * Sizes are gzipped, as the server sends them. A screen's first load is its entry plus every chunk
 * it imports statically; chunks loaded with `import()` (editors, charts, the map) do not count.
 */

const DIST = join(import.meta.dirname, '..', 'dist');
const MANIFEST = join(DIST, '.vite', 'manifest.json');

/** Gzipped JavaScript a screen may load before drawing, in kB. */
const JS_BUDGET = 140;

/** Gzipped CSS a screen may load before drawing, in kB. */
const CSS_BUDGET = 32;

/** Libraries too heavy for a first load: each one must arrive with `import()`, when it is needed. */
const ON_DEMAND = /apexcharts|mapbox-gl|tiptap|RichText/i;

interface ManifestChunk {
	file: string;
	name?: string;
	src?: string;
	isEntry?: boolean;
	imports?: string[];
	css?: string[];
}

const manifest: Record<string, ManifestChunk> = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {};
const gzipped = (file: string) => gzipSync(readFileSync(join(DIST, file))).length / 1024;

/** The chunks an entry loads before running, itself included, and their stylesheets. */
function firstLoad(key: string): { chunks: ManifestChunk[]; css: string[] } {
	const seen = new Set<string>();
	const css = new Set<string>();

	const walk = (id: string) => {
		if (seen.has(id) || !manifest[id]) {
			return;
		}

		seen.add(id);
		manifest[id].css?.forEach((file) => css.add(file));
		manifest[id].imports?.forEach(walk);
	};

	walk(key);

	return { chunks: [...seen].map((id) => manifest[id]), css: [...css] };
}

// `theme` and `analytics` are plain scripts outside any app, measured with the rest all the same.
const screens = Object.entries(entries).map(([name, source]) => ({ name, key: source }));

describe.skipIf(!existsSync(MANIFEST))('first load of each screen', () => {
	it('has every entry of the build in the manifest', () => {
		expect(screens.filter(({ key }) => !manifest[key]?.isEntry).map(({ name }) => name)).toEqual([]);
	});

	it.each(screens)('$name stays within the JavaScript budget', ({ key }) => {
		const size = firstLoad(key).chunks.reduce((total, chunk) => total + gzipped(chunk.file), 0);

		expect(Math.round(size)).toBeLessThanOrEqual(JS_BUDGET);
	});

	it.each(screens)('$name stays within the CSS budget', ({ key }) => {
		const size = firstLoad(key).css.reduce((total, file) => total + gzipped(file), 0);

		expect(Math.round(size)).toBeLessThanOrEqual(CSS_BUDGET);
	});

	it('finds the heavy libraries in the build, so the next check has something to miss', () => {
		const names = Object.values(manifest).map((chunk) => chunk.src ?? chunk.file);

		expect(names.filter((name) => ON_DEMAND.test(name)).length).toBeGreaterThanOrEqual(3);
	});

	it.each(screens)('$name loads charts, the map and the editor only on demand', ({ key }) => {
		const heavy = firstLoad(key)
			.chunks.map((chunk) => chunk.src ?? chunk.file)
			.filter((name) => ON_DEMAND.test(name));

		expect(heavy).toEqual([]);
	});
});
