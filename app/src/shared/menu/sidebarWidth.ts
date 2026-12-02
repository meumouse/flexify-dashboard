/**
 * The width of the sidebar when the site lets it be dragged (`sidebar_resizable`).
 *
 * Kept per browser: it follows the screen it was set on, and a person with a laptop and a wide
 * monitor wants two different widths.
 */

export const DEFAULT_WIDTH = 290;
export const MIN_WIDTH = 220;
export const MAX_WIDTH = 400;

/** The icon rail of a collapsed sidebar (TailAdmin). */
export const COLLAPSED_WIDTH = 90;

const KEY = 'fd-sidebar-width';

export const clampSidebarWidth = (value: number): number => (Number.isFinite(value) ? Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, value))) : DEFAULT_WIDTH);

/** The width saved in this browser, or the default. */
export const readSidebarWidth = (): number => {
	try {
		const stored = Number(window.localStorage.getItem(KEY));

		return stored ? clampSidebarWidth(stored) : DEFAULT_WIDTH;
	} catch {
		return DEFAULT_WIDTH;
	}
};

/** Save a width for this browser; it is clamped first. */
export const storeSidebarWidth = (value: number): number => {
	const width = clampSidebarWidth(value);

	try {
		window.localStorage.setItem(KEY, String(width));
	} catch {
		// The width then lasts for this visit only.
	}

	return width;
};
