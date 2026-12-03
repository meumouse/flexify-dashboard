import '@/modules/login/login.css';

import { h } from 'vue';
import { mountScreen } from '@/core/mount';
import LoginScreen from '@/modules/login/LoginScreen.vue';
import type { LoginConfig } from '@/modules/login/login';

/*
 * The login screen stands on its own: nobody is signed in, so there is no REST nonce, no boot data
 * and no shell. Its configuration is what Login.php prints as `window.flexifyDashboardLoginConfig`.
 *
 * WordPress's own form stays in the page as a fallback, revealed if this never mounts.
 */
const fallback = document.getElementById('flexify-dashboard-login-fallback');
const REVEAL_AFTER = 3000;

function showFallback(): void {
	document.body.classList.remove('fd-modern-login-pending', 'fd-modern-login-mounted');

	if (fallback) {
		fallback.hidden = false;
	}
}

const reveal = window.setTimeout(showFallback, REVEAL_AFTER);

try {
	const config = (window as unknown as { flexifyDashboardLoginConfig?: LoginConfig }).flexifyDashboardLoginConfig ?? {};
	const app = mountScreen('fd-login-app', { render: () => h(LoginScreen, { config }) }, { screen: false });

	window.clearTimeout(reveal);

	if (app) {
		document.body.classList.remove('fd-modern-login-pending');
		document.body.classList.add('fd-modern-login-mounted');

		if (fallback) {
			fallback.hidden = true;
		}
	} else {
		showFallback();
	}
} catch (error) {
	window.clearTimeout(reveal);
	showFallback();
	console.error('Flexify Dashboard login mount failed.', error);
}
