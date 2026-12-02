import '@/apps/css/nav-menus.css';

import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import NavMenusApp from '@/modules/nav-menus/NavMenusApp.vue';

bootData();

mountScreen('fd-nav-menus-page', NavMenusApp);
