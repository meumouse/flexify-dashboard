import '@/styles/shell.css';

import { mountScreen } from '@/core/mount';
import { MENU_SCRIPT_ID } from '@/shared/menu/read';
import AppShell from '@/shell/AppShell.vue';

/*
 * The shell wraps every wp-admin screen, so it mounts into a node of its own at the top of the body
 * instead of replacing a page. The menu the plugin prints is what says this is one of those screens;
 * the module runs after the document is parsed, so the tag is there by now.
 */
if (document.getElementById(MENU_SCRIPT_ID)) {
	const container = document.createElement('div');

	container.id = 'flexify-dashboard-app-wrapper';
	document.body.prepend(container);

	mountScreen(container.id, AppShell, { isolate: false, screen: false });
}

// The inline style that hides the page until the shell is ready can go now.
document.querySelector('#fd-temporary-body-hider')?.remove();
