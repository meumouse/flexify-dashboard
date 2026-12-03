import '@/apps/css/store-settings.css';

import { bootData, bootJson } from '@/core/boot';
import { mountScreen, type ScreenOptions } from '@/core/mount';
import SettingsApp from '@/modules/woocommerce/settings/SettingsApp.vue';
import { settingsRoutes } from '@/modules/woocommerce/settings/routes';
import { SETTINGS_BOOT_ID } from '@/modules/woocommerce/settings/store';
import { createWooRouter } from '@/modules/woocommerce/router';
import { WOO_SCRIPT } from '@/modules/woocommerce/store';
import type { SettingsBoot } from '@/shared/woo/settings';

/**
 * Mount the screen on the element the PHP page printed, or the one the shell made for it.
 *
 * @param options What the shell shares with a screen it hosts; empty when the page loaded the screen itself.
 * @returns The app, or `null` when the mount point is not on the page.
 */
export function mount(options: ScreenOptions = {}) {
	// The screen's own tag, so the payload the PHP prints on it is part of the boot data.
	bootData(WOO_SCRIPT);

	const view = bootJson<Partial<SettingsBoot>>(SETTINGS_BOOT_ID, {}).view ?? 'schema';

	return mountScreen('fd-store-settings-page', SettingsApp, { ...options, setup: (app) => app.use(createWooRouter(settingsRoutes(view))) });
}
