/**
 * What tells the shell that its own data is out of date.
 *
 * The menu and the toolbar are built by the request that printed the page. A screen that changes what
 * they hold without leaving the page (a plugin switched on or off) says so here, and the shell reads
 * them again. A screen never reaches into the shell: it may be running on a page without one.
 */

const listeners = new Set<() => void>();

/**
 * Be told when the menu and the toolbar on the page no longer match the site.
 *
 * @param listener Called each time a screen reports the change.
 * @returns A function that stops the listening.
 */
export function onShellDataStale(listener: () => void): () => void {
	listeners.add(listener);

	return () => {
		listeners.delete(listener);
	};
}

/** Report that something just changed what the menu and the toolbar should show. */
export function markShellDataStale(): void {
	listeners.forEach((listener) => listener());
}
