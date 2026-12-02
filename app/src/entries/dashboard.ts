// The card registry is plain shared JavaScript that translates through a global while it is being
// evaluated, so the globals go in first.
import '@/core/globals';

import '@/apps/css/dashboard.css';

import { mountScreen } from '@/core/mount';
import DashboardPage from '@/modules/dashboard/DashboardPage.vue';
import { registerNativeCards } from '@/modules/dashboard/register';
import { registerDeclarativeWidgets } from '@/widgets/register';

registerNativeCards();
registerDeclarativeWidgets();

mountScreen('fd-dashboard-page', DashboardPage);
