import '@/apps/css/tools.css';

import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import ToolsApp from '@/modules/tools/ToolsApp.vue';

bootData();

mountScreen('fd-tools-page', ToolsApp);
