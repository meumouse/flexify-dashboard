import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Every `--fd-ui-*` variable a component reads must be declared in a stylesheet. An undeclared one
 * fails silently: `hover:bg-(--fd-ui-button-primary-hover-bg)` without a value left hovered buttons
 * with no background at all, white text on a white card.
 */

const SRC = join(__dirname, '..', '..', 'src');

function files(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);

		if (statSync(path).isDirectory()) {
			return name === 'react' ? [] : files(path);
		}

		return /\.(vue|ts|js|css)$/.test(name) && !/\.test\.ts$/.test(name) ? [path] : [];
	});
}

describe('kit variables', () => {
	it('are declared wherever they are read', () => {
		const declared = new Set<string>();
		const read = new Map<string, string>();

		for (const path of files(SRC)) {
			const source = readFileSync(path, 'utf8');

			for (const [, name] of source.matchAll(/(--fd-ui-[a-z0-9-]+)\s*:/g)) {
				declared.add(name);
			}

			// A read with its own fallback (`var(--fd-ui-bottom-bar, 0px)`, set by the shell at run time) is fine.
			for (const [, name] of source.matchAll(/(?:var\(|\(|\[)(--fd-ui-[a-z0-9-]+)(?![a-z0-9-])(?!\s*,)/g)) {
				if (!read.has(name)) {
					read.set(name, relative(SRC, path));
				}
			}
		}

		const missing = [...read].filter(([name]) => !declared.has(name)).map(([name, where]) => `${name} (read in ${where})`);

		expect(missing).toEqual([]);
	});
});

describe('Account Genius variables', () => {
	it('are not read anywhere: the kit runs on --fd-ui-*', () => {
		const leftovers = files(SRC)
			.filter((path) => readFileSync(path, 'utf8').includes('var(--ag-'))
			.map((path) => relative(SRC, path));

		expect(leftovers).toEqual([]);
	});
});
