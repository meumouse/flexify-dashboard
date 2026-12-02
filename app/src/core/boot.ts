import { readWpData } from '@/shared/wp/script-data';
import type { WpData } from '@/shared/wp/types';

/**
 * What the PHP prints on the page for the screens to start from, without a request.
 *
 * Two forms, both ours (AGENTS.md, section 1 — reading our own tags is not reading WordPress markup):
 *
 * - data attributes on `#fd-script` (site, user, REST root and nonce, plugin settings) and on a
 *   screen's own script tag, read by `readWpData()`, shared with the legacy React tree;
 * - `<script type="application/json" id>` blocks for structured data that has a REST route too:
 *   the admin menu (`fd-admin-menu`), the WordPress toolbar, the notices.
 *
 * Both are read once per page load and cached: they describe the page as it was rendered.
 */

let wpData: WpData | null = null;
const jsonBlocks = new Map<string, unknown>();

/**
 * The site and user data of `#fd-script`, plus the payload of a screen's own tag.
 *
 * @param pageSelector Selector of the screen's script tag, when it prints one.
 */
export function bootData(pageSelector?: string): WpData {
	wpData ??= readWpData('#fd-script', pageSelector);

	return wpData;
}

/**
 * A JSON block the PHP printed, parsed, or `fallback` when the page has none (or it is malformed —
 * a broken block must not take the screen down with it).
 *
 * @param id Id of the `<script type="application/json">` element.
 * @param fallback Value when the block is missing.
 */
export function bootJson<T>(id: string, fallback: T): T {
	if (!jsonBlocks.has(id)) {
		const text = typeof document === 'undefined' ? null : document.getElementById(id)?.textContent;
		let value: unknown = undefined;

		if (text) {
			try {
				value = JSON.parse(text);
			} catch {
				value = undefined;
			}
		}

		jsonBlocks.set(id, value);
	}

	return (jsonBlocks.get(id) as T | undefined) ?? fallback;
}

/** Forget what was read, so a test can print a different page. */
export function resetBoot(): void {
	wpData = null;
	jsonBlocks.clear();
}
