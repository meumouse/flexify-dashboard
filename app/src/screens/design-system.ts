import '@/apps/css/design-system.css';

import { mountScreen, type ScreenOptions } from '@/core/mount';
import DesignSystemPage from '@/modules/design-system/DesignSystemPage.vue';

/**
 * Mount the screen on the element the PHP page printed, or the one the shell made for it.
 *
 * @param options What the shell shares with a screen it hosts; empty when the page loaded the screen itself.
 * @returns The app, or `null` when the mount point is not on the page.
 */
export function mount(options: ScreenOptions = {}) {
	return mountScreen('fd-design-system-app', DesignSystemPage, options);
}
