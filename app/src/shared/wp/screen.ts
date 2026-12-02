/**
 * The wp-admin screen a screen of the panel replaced, as `ModernScreen` (PHP) prints it in
 * `#fd-screen`: where the native one is, and the contextual help WordPress and plugins registered
 * for it. A page of the panel that replaced nothing prints no block, and there is nothing to offer.
 */

export const SCREEN_SCRIPT_ID = 'fd-screen';

/** One tab of the contextual help. `content` is HTML, cleaned before it is rendered. */
export interface HelpTab {
	id: string;
	title: string;
	content: string;
}

export interface ScreenInfo {
	/** Address of the native screen (`fd_classic=1`), or '' when this page replaced none. */
	classicUrl: string;
	help: {
		tabs: HelpTab[];
		/** HTML of the "For more information" column, or ''. */
		sidebar: string;
	};
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/**
 * The printed block as the shell uses it. Anything missing or of the wrong shape becomes empty, so
 * a block an older PHP printed (or none at all) draws nothing instead of failing.
 *
 * @param raw The parsed JSON of `#fd-screen`, or null.
 */
export function parseScreen(raw: unknown): ScreenInfo {
	const data = (raw && typeof raw === 'object' ? raw : {}) as { classic_url?: unknown; help?: { tabs?: unknown; sidebar?: unknown } };
	const tabs = Array.isArray(data.help?.tabs) ? data.help.tabs : [];

	return {
		classicUrl: text(data.classic_url),
		help: {
			tabs: tabs
				.map((tab) => (tab && typeof tab === 'object' ? (tab as Record<string, unknown>) : {}))
				.map((tab) => ({ id: text(tab.id), title: text(tab.title), content: text(tab.content) }))
				.filter((tab) => tab.id && tab.title && tab.content),
			sidebar: text(data.help?.sidebar),
		},
	};
}
