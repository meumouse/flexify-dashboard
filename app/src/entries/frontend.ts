import '@/apps/css/frontend.css';

import { createPinia } from 'pinia';
import { createApp } from 'vue';
import FrontendBar from '@/modules/frontend/FrontendBar.vue';

/*
 * The plugin's bar on the site itself, in place of the WordPress toolbar.
 *
 * It renders inside a shadow root: on the public site the theme's CSS is in charge of the page, and
 * unlayered theme rules (`button { … }`) would beat the plugin's layered ones. A shadow root is the
 * only way to keep the theme out of the bar, and the bar's preflight out of the theme.
 *
 * The bar mounts into a node of its own, not into WordPress's toolbar. Once it is up, the class on
 * `<html>` lets the inline style Frontend.php prints hide WordPress's toolbar, which until then is
 * only transparent; if this never runs, nothing is hidden for good.
 */

/** Id WordPress gives the `<link>` of the entry's stylesheet (handle `flexify-dashboard-frontend`). */
const STYLE_ID = 'flexify-dashboard-frontend-css';
const READY_CLASS = 'fd-frontend-bar-ready';

/**
 * Give the shadow root the plugin's stylesheet, which it would not inherit. The document keeps its
 * copy: `@property` registrations and the `:root` tokens only work from there, and reach the bar
 * through inheritance.
 */
function adoptStyles(root: ShadowRoot): void {
	const link = document.getElementById(STYLE_ID) as HTMLLinkElement | null;

	const adopt = () => {
		if (!link?.sheet || typeof CSSStyleSheet === 'undefined') {
			return;
		}

		try {
			const sheet = new CSSStyleSheet();

			[...link.sheet.cssRules].forEach((rule) => sheet.insertRule(rule.cssText, sheet.cssRules.length));
			root.adoptedStyleSheets = [sheet];
		} catch {
			// A stylesheet served from another origin (a CDN) will not say what is in it; the bar then
			// renders unstyled rather than not at all.
		}
	};

	if (link && !link.sheet) {
		link.addEventListener('load', adopt, { once: true });
	} else {
		adopt();
	}
}

if (!document.getElementById('fd-frontend-bar')) {
	const host = document.createElement('div');

	host.id = 'fd-frontend-bar';
	document.body.append(host);

	const root = host.attachShadow({ mode: 'open' });

	adoptStyles(root);

	// The plugin's CSS is scoped to this class (docs/arquitetura-css.md).
	const container = document.createElement('div');

	container.className = 'flexify-dashboard-isolation';
	root.append(container);

	createApp(FrontendBar).use(createPinia()).mount(container);
	document.documentElement.classList.add(READY_CLASS);
}
