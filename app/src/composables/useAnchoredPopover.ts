import { onBeforeUnmount, toValue, useId, watch, type MaybeRefOrGetter, type Ref } from 'vue';

/** Side of the trigger the panel opens on, and the edge of the trigger it lines up with. */
export interface AnchorPlacement {
	/** `inline-end` opens beside the trigger (a submenu next to its menu), top edges lined up; `align` does not apply to it. */
	placement?: 'bottom' | 'top' | 'inline-end';
	align?: 'start' | 'end';
	/** Space between trigger and panel, in pixels. */
	gap?: number;
}

/**
 * Show a panel (menu, list, tooltip) next to its trigger, in the top layer.
 *
 * The panel carries the `popover` attribute and is shown with `showPopover()`: it renders above
 * every stacking context — modal dialogs included, which is what a select inside a modal needs — and
 * no portal or z-index is involved. CSS anchor positioning places it and flips it at the viewport
 * edges (modern-web-guidance, `viewport-aware-dropdowns`). Where anchor positioning is missing, the
 * same placement is computed from the trigger's rectangle and kept in sync on scroll and resize.
 *
 * The panel is expected to be rendered only while open (`v-if="open"`): this composable then lifts it
 * into the top layer when it appears, and reports a light dismiss (click outside, Escape on an
 * `auto` popover) back to `open`. Without the Popover API (old browsers, test DOMs) the panel simply
 * stays where it is rendered.
 *
 * @param anchor The trigger element.
 * @param panel The panel element (with `popover="auto"` or `popover="manual"`).
 * @param open Whether the panel is shown.
 * @param position Placement relative to the trigger.
 */
export function useAnchoredPopover(
	anchor: Ref<HTMLElement | null>,
	panel: Ref<HTMLElement | null>,
	open: Ref<boolean>,
	position: MaybeRefOrGetter<AnchorPlacement> = {},
) {
	// `useId()` alone repeats across Vue apps, and the shell and the screen are two: with the same
	// name on two triggers the browser anchors to the last one in the document, and the shell's "New"
	// menu opened under a date field of the screen.
	const name = `--fd-anchor-${useId()}-${Math.random().toString(36).slice(2, 8)}`;
	const supportsAnchor = typeof CSS !== 'undefined' && CSS.supports?.('anchor-name: --a') === true;

	function place(): void {
		const element = panel.value;
		const trigger = anchor.value;

		if (!element || !trigger) {
			return;
		}

		const { placement = 'bottom', align = 'start', gap = 8 } = toValue(position);
		const style = element.style;

		style.inset = 'auto';
		style.margin = '0';

		if (supportsAnchor) {
			trigger.style.setProperty('anchor-name', name);
			style.setProperty('position-anchor', name);

			if (placement === 'inline-end') {
				style.setProperty('position-area', 'span-block-end inline-end');
				style.setProperty('position-try-fallbacks', 'flip-block, flip-inline, flip-block flip-inline');
				style.setProperty('margin-inline-start', `${gap}px`);

				return;
			}

			// `span-left` grows towards the left from the trigger's right edge: that is "align end".
			style.setProperty('position-area', `${placement} ${align === 'end' ? 'span-left' : 'span-right'}`);
			style.setProperty('position-try-fallbacks', 'flip-block, flip-inline');
			style.setProperty(placement === 'bottom' ? 'margin-top' : 'margin-bottom', `${gap}px`);

			return;
		}

		const rect = trigger.getBoundingClientRect();
		const width = element.offsetWidth;
		const height = element.offsetHeight;

		style.position = 'fixed';

		if (placement === 'inline-end') {
			const rtl = getComputedStyle(trigger).direction === 'rtl';

			style.top = `${Math.max(8, Math.min(rect.top, window.innerHeight - height - 8))}px`;
			style.left = `${rtl ? rect.left - gap - width : rect.right + gap}px`;

			return;
		}

		const roomBelow = window.innerHeight - rect.bottom;
		const below = placement === 'bottom' ? roomBelow >= height + gap || roomBelow >= rect.top : rect.top < height + gap;
		const left = align === 'end' ? rect.right - width : rect.left;

		style.top = `${below ? rect.bottom + gap : rect.top - gap - height}px`;
		style.left = `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`;
	}

	/*
	 * A click on the trigger of an open `auto` popover light-dismisses it on pointerdown, and the
	 * click that follows would open it again. The trigger checks this to make that click a close.
	 */
	let dismissedAt = 0;

	function onToggle(event: Event): void {
		if ((event as ToggleEvent).newState === 'closed') {
			dismissedAt = performance.now();
			open.value = false;
		}
	}

	/** Whether the panel was light-dismissed a moment ago (by the press that is now clicking the trigger). */
	const justDismissed = (): boolean => performance.now() - dismissedAt < 300;

	const reposition = () => place();

	function show(element: HTMLElement): void {
		element.addEventListener('toggle', onToggle);

		if (typeof element.showPopover === 'function' && !element.matches(':popover-open')) {
			element.showPopover();
		}

		place();

		if (!supportsAnchor) {
			window.addEventListener('scroll', reposition, true);
			window.addEventListener('resize', reposition);
		}
	}

	function hide(element: HTMLElement | null): void {
		window.removeEventListener('scroll', reposition, true);
		window.removeEventListener('resize', reposition);
		// A closed panel leaves no anchor behind for another panel to find.
		anchor.value?.style.removeProperty('anchor-name');

		if (element) {
			element.removeEventListener('toggle', onToggle);
		}
	}

	// The panel element appears and disappears with `open`; follow the element, not the flag.
	watch(
		panel,
		(element, previous) => {
			hide(previous);

			if (element) {
				show(element);
			}
		},
		{ flush: 'post' },
	);

	onBeforeUnmount(() => hide(panel.value));

	return { place, justDismissed };
}
