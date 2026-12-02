import '@/apps/css/file-editor.css';

import { bootData } from '@/core/boot';
import { mountScreen } from '@/core/mount';
import FileEditorApp from '@/modules/file-editor/FileEditorApp.vue';

bootData();

mountScreen('fd-file-editor-page', FileEditorApp);
