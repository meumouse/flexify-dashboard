import '@/apps/css/tools.css';

import { mountScreen, type ScreenOptions } from '@/core/mount';
import ToolsApp from '@/modules/tools/ToolsApp.vue';

/**
 * Mount the screen on the element the PHP page printed, or the one the shell made for it.
 *
 * @param options What the shell shares with a screen it hosts; empty when the page loaded the screen itself.
 * @returns The app, or `null` when the mount point is not on the page.
 */
export function mount(options: ScreenOptions = {}) {
	return mountScreen('fd-tools-page', ToolsApp, options);
}
