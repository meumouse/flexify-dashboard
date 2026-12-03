import '@/apps/css/connectors.css';

import { mountScreen, type ScreenOptions } from '@/core/mount';
import ConnectorsApp from '@/modules/connectors/ConnectorsApp.vue';

/**
 * Mount the screen on the element the PHP page printed, or the one the shell made for it.
 *
 * @param options What the shell shares with a screen it hosts; empty when the page loaded the screen itself.
 * @returns The app, or `null` when the mount point is not on the page.
 */
export function mount(options: ScreenOptions = {}) {
	return mountScreen('fd-connectors-page', ConnectorsApp, options);
}
