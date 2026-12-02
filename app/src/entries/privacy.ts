import '@/apps/css/privacy.css';

import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import PrivacyApp from '@/modules/privacy/PrivacyApp.vue';

bootData();

mountScreen('fd-privacy-page', PrivacyApp);
