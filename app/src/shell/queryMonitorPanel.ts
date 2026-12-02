/**
 * Query Monitor's panel, fitted beside the shell's sidebar.
 *
 * QM docks its panel to the bottom of the screen and leaves room on the left for the native admin
 * menu: `width: calc(100% - 160px) !important` (36px when folded). The shell's sidebar is wider, and
 * resizable, so the panel ran under it. The panel lives in an open shadow root that page CSS cannot
 * reach, so the correction is a stylesheet adopted into that root. It reads the sidebar's width from
 * `--fd-shell-sidebar-width`, which AppShell keeps on `:root` (custom properties cross into shadow
 * trees); below 1024px the sidebar is a drawer and the panel takes the whole width.
 *
 * The panel docked to the right (`qm-show-right`) and the editor's fullscreen mode keep QM's own sizes.
 */

// QM writes its sizes on `#query-monitor-main`; the selector carries the id too, and one class more
// than QM's most specific rule (`.wp-admin.auto-fold` under a media query), so it wins on specificity.
const PANEL_SELECTOR = '#query-monitor-main.qm-container.wp-admin:not(.qm-show-right):not(.fullscreen-mode)';

const PANEL_CSS = `
${PANEL_SELECTOR} {
	width: 100% !important;
}

@media (width >= 1024px) {
	${PANEL_SELECTOR} {
		width: calc(100% - var(--fd-shell-sidebar-width, 0px)) !important;
	}
}
`;

let sheet: CSSStyleSheet | null = null;

/** Adopt the stylesheet into QM's shadow root; true once it is there. Safe to call again. */
function adopt(): boolean {
	const root = document.getElementById('query-monitor-container')?.shadowRoot;

	if (!root) {
		return false;
	}

	if (!sheet) {
		sheet = new CSSStyleSheet();
		sheet.replaceSync(PANEL_CSS);
	}

	if (!root.adoptedStyleSheets.includes(sheet)) {
		root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
	}

	return true;
}

/**
 * Fit the panel once QM has built it. QM attaches its shadow root on DOMContentLoaded, and the shell
 * mounts from a module script, which runs while the document is already `interactive` but before
 * that event — so the root is usually not there yet. `load` covers a shell mounted after the event
 * has gone by. Without Query Monitor on the page there is no container and nothing happens.
 */
export function fitQueryMonitorPanel(): void {
	if (adopt() || document.readyState === 'complete') {
		return;
	}

	document.addEventListener('DOMContentLoaded', adopt, { once: true });
	window.addEventListener('load', adopt, { once: true });
}
