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
