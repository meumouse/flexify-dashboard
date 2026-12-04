import { computed, ref, type ComputedRef } from 'vue';
import { readMainData, readPageData, type WpMainData } from '@/shared/wp/script-data';
import type { WpData } from '@/shared/wp/types';

/**
 * What the PHP prints for the screens to start from, without a request.
 *
 * Two forms, both ours (AGENTS.md, section 1 — reading our own tags is not reading WordPress markup):
 *
 * - data attributes on `#fd-script` (site, user, REST root and nonce, plugin settings) and on a
 *   screen's own script tag;
 * - `<script type="application/json" id>` blocks for structured data: the admin menu
 *   (`fd-admin-menu`), the WordPress toolbar, the notices, a screen's own payload.
 *
 * `#fd-script` describes the site and the user, so it is read once per document. The rest describes
 * one screen. When the page loaded that screen, it is in the document; when the shell swapped the
 * screen in without a page load, the shell fetched the same data and hands it over with
 * {@link setScreenBoot}, and it wins over whatever the document still holds from the first screen.
 */

/** What a screen starts from when the shell shows it without a page load. */
export interface ScreenBoot {
	/** The attributes the PHP would print on the screen's own script tag. */
	attrs?: Record<string, string>;
	/** The JSON blocks the PHP would print, by element id. */
	json?: Record<string, unknown>;
}

const MAIN_TAG = '#fd-script';

let main: WpMainData | null = null;
let wpData: WpData | null = null;
let pageSelector: string | undefined;
let screen: ScreenBoot | null = null;
const jsonBlocks = new Map<string, unknown>();
/** Bumped whenever the screen's data changes, for {@link liveBootJson}. */
const revision = ref(0);

/** The screen's own tag: the one the shell was given, or the one in the document. */
function pageTag(): Element | null {
	if (screen?.attrs) {
		const tag = document.createElement('script');

		Object.entries(screen.attrs).forEach(([name, value]) => tag.setAttribute(name, value));

		return tag;
	}

	return pageSelector ? document.querySelector(pageSelector) : null;
}

/**
 * The site and user data of `#fd-script`, plus the payload of the current screen's own tag.
 *
 * A screen names its tag when it mounts; from then on every caller gets that payload, with or
 * without the selector, until another screen names its own.
 *
 * @param selector Selector of the screen's script tag, when it prints one.
 */
export function bootData(selector?: string): WpData {
	if (selector && selector !== pageSelector) {
		pageSelector = selector;
		wpData = null;
	}

	if (!wpData) {
		const mainTag = typeof document === 'undefined' ? null : document.querySelector(MAIN_TAG);

		main ??= readMainData(mainTag);
		wpData = { ...main, page: typeof document === 'undefined' ? {} : readPageData([mainTag, pageTag()]) };
	}

	return wpData;
}

/**
 * A JSON block the PHP printed, parsed, or `fallback` when there is none (or it is malformed — a
 * broken block must not take the screen down with it).
 *
 * @param id Id of the `<script type="application/json">` element.
 * @param fallback Value when the block is missing.
 */
export function bootJson<T>(id: string, fallback: T): T {
	if (screen?.json && id in screen.json) {
		return (screen.json[id] as T | null | undefined) ?? fallback;
	}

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

/**
 * A JSON block that follows the screen on show: {@link bootJson}, read again whenever the shell swaps
 * the screen.
 *
 * For what outlives a screen — the shell's own parts, which draw the toolbar, the notices and the
 * help of whichever screen is on the page. A screen reads its blocks once, with `bootJson()`: it is
 * mounted anew for each visit.
 *
 * @param id Id of the `<script type="application/json">` element.
 * @param fallback Value when the block is missing.
 */
export function liveBootJson<T>(id: string, fallback: T): ComputedRef<T> {
	return computed(() => {
		// Read for the dependency: the blocks themselves are not reactive.
		void revision.value;

		return bootJson(id, fallback);
	});
}

/**
 * Start a screen from data the shell fetched instead of from the document.
 *
 * Called by the shell right before it mounts a screen it navigated to. The previous screen's tag and
 * blocks are forgotten; the site and user data stay, they belong to the document.
 *
 * @param next The screen's data, or `null` to go back to reading the document.
 */
export function setScreenBoot(next: ScreenBoot | null): void {
	screen = next;
	wpData = null;
	pageSelector = undefined;
	jsonBlocks.clear();
	revision.value++;
}

/**
 * Replace some JSON blocks of the screen on the page, leaving the rest as it is.
 *
 * For data that changed under a screen that stays: the shell read its own blocks again after
 * something on the screen changed them (a plugin switched on adds to the toolbar). Whoever reads the
 * block with {@link liveBootJson} draws the new value.
 *
 * @param blocks The new values, by element id.
 */
export function patchBootJson(blocks: Record<string, unknown>): void {
	if (screen) {
		screen = { ...screen, json: { ...screen.json, ...blocks } };
	} else {
		Object.entries(blocks).forEach(([id, value]) => jsonBlocks.set(id, value));
	}

	revision.value++;
}

/** Forget what was read, so a test can print a different page. */
export function resetBoot(): void {
	main = null;
	setScreenBoot(null);
}
