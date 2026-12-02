/**
 * Lift a `popover="manual"` element into the top layer, where it renders above every stacking
 * context — a modal `<dialog>` included — without a portal or a z-index.
 *
 * A no-op where the Popover API is missing (old browsers, test DOMs): the element then stays where it
 * is rendered, positioned by its own classes. Calling it on an element already shown is harmless.
 *
 * @param element The popover element, or nothing yet.
 */
export function showInTopLayer(element: HTMLElement | null | undefined): void {
	if (element && typeof element.showPopover === 'function' && !element.matches(':popover-open')) {
		element.showPopover();
	}
}

/**
 * Name of the event the admin shell dispatches on `document` after moving the page into its frame.
 * A moved element drops out of the top layer, so what was shown there by then has to be shown again.
 */
export const CONTENT_MOVED = 'fd:content-moved';
