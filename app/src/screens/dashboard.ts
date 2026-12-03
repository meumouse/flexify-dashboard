// The card registry is plain shared JavaScript that translates through a global while it is being
// evaluated, so the globals go in first.
import '@/core/globals';

import '@/apps/css/dashboard.css';

import { mountScreen, type ScreenOptions } from '@/core/mount';
import DashboardPage from '@/modules/dashboard/DashboardPage.vue';
import { registerNativeCards } from '@/modules/dashboard/register';
import { registerDeclarativeWidgets } from '@/widgets/register';

// The card registry belongs to the document and refuses an id it already has, so the cards are
// registered on the first visit only; later visits find them there.
let registered = false;

/**
 * Mount the screen on the element the PHP page printed, or the one the shell made for it.
 *
 * @param options What the shell shares with a screen it hosts; empty when the page loaded the screen itself.
 * @returns The app, or `null` when the mount point is not on the page.
 */
export function mount(options: ScreenOptions = {}) {
	if (!registered) {
		registered = true;
		registerNativeCards();
		registerDeclarativeWidgets();
	}

	return mountScreen('fd-dashboard-page', DashboardPage, options);
}
