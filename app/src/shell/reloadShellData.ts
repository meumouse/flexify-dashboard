import { patchBootJson } from '@/core/boot';
import { fetchScreen } from '@/core/screenContext';
import { BAR_SCRIPT_ID } from '@/shared/menu/bar';
import { MENU_SCRIPT_ID } from '@/shared/menu/read';
import type { MenuPayloadItem } from '@/shared/menu/types';
import { refreshAdminMenu } from './useAdminMenu';

/** The address without its fragment: the route inside a screen is not another page to the server. */
const page = (): string => window.location.pathname + window.location.search;

/**
 * Read the menu and the toolbar again and draw them, with the screen on the page left as it is.
 *
 * Neither has a route that could answer them outside an admin request (AGENTS.md, section 1), so the
 * address of the page is asked for its screen, as a navigation would, and only the shell's two blocks
 * are taken from the answer. When the address does not answer a screen nothing changes: the next page
 * load brings them.
 */
export async function reloadShellData(): Promise<void> {
	const asked = page();
	let answer = await fetchScreen(window.location.href);

	// A plugin often answers the first admin request after it is switched on with a redirect to its
	// welcome page, and only that one. The address is asked again instead of followed.
	if (answer.kind === 'redirect') {
		answer = await fetchScreen(window.location.href);
	}

	// The user moved on meanwhile: that navigation brought its own menu and toolbar.
	if (answer.kind !== 'screen' || page() !== asked) {
		return;
	}

	const { json } = answer.context;

	if (Array.isArray(json[MENU_SCRIPT_ID])) {
		refreshAdminMenu(json[MENU_SCRIPT_ID] as MenuPayloadItem[]);
	}

	if (BAR_SCRIPT_ID in json) {
		patchBootJson({ [BAR_SCRIPT_ID]: json[BAR_SCRIPT_ID] });
	}
}
