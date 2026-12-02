import type { RouteRecordRaw } from 'vue-router';
import NoticesList from './NoticesList.vue';

/** Routes of the notices screen, in the address hash (`#/notice/12`, `#/notice/new`). The editor carries Tiptap, so it loads on demand. */
export const routes: RouteRecordRaw[] = [
	{ path: '/', component: NoticesList },
	{ path: '/notice/:id', component: () => import('./NoticeEditor.vue') },
	{ path: '/:pathMatch(.*)*', redirect: '/' },
];
