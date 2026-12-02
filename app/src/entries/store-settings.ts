import '@/apps/css/store-settings.css';

import { bootData, bootJson } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import SettingsApp from '@/modules/woocommerce/settings/SettingsApp.vue';
import { settingsRoutes } from '@/modules/woocommerce/settings/routes';
import { SETTINGS_BOOT_ID } from '@/modules/woocommerce/settings/store';
import { createWooRouter } from '@/modules/woocommerce/router';
import { WOO_SCRIPT } from '@/modules/woocommerce/store';
import type { SettingsBoot } from '@/shared/woo/settings';

// The page tag is read first: the boot data is read once, and whoever asks first decides which tags.
bootData(WOO_SCRIPT);

const view = bootJson<Partial<SettingsBoot>>(SETTINGS_BOOT_ID, {}).view ?? 'schema';

mountScreen('fd-store-settings-page', SettingsApp, { setup: (app) => app.use(createWooRouter(settingsRoutes(view))) });
