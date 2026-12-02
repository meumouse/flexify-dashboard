import { onBeforeUnmount, onMounted, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue';
import { CONTENT_MOVED } from './topLayer';

/**
 * Drive a native `<dialog>` as a modal from a `v-model:open` ref.
 *
 * The browser does what overlays used to rebuild by hand: the page behind becomes inert, focus stays
 * inside and returns to the invoker on close, Escape and the mobile back gesture close it, and the
 * dialog sits in the top layer above everything (modern-web-guidance, `dialog`). So there is no focus
 * trap, no `role="dialog"`, no Escape handler and no portal here — only the two-way link between the
 * ref and the element, plus what `closedby` cannot do everywhere yet.
 *
 * Bind the returned handlers on the element:
 *
 * ```vue
 * <dialog ref="dialog" :closedby="dismissible ? 'any' : 'none'" v-on="handlers">
 * ```
 *
 * @param dialog The `<dialog>` element.
 * @param open Whether it is open; set to `false` when the user closes it.
 * With `animateExit`, closing sets `data-closing` on the still-open dialog and calls `close()` only
 * once the transitions that attribute starts have run, so the dialog can leave the way it came in.
 * Leaving the top layer by transitioning `display` and `overlay` would do it in pure CSS, but Firefox
 * and Safari cut the dialog off at once (modern-web-guidance, `animate-to-from-top-layer`). Escape and
 * a click outside are routed through the same path. `shown` stays true until the dialog has closed,
 * for content that has to stay on screen while it leaves.
 *
 * @param dialog The `<dialog>` element.
 * @param open Whether it is open; set to `false` when the user closes it.
 * @param dismissible Whether Escape and a click outside may close it. A dialog that is not
 *                    dismissible (a form with unsaved changes) closes only through its own controls.
 * @param animateExit Whether to wait for the closing transitions before closing.
 */
export function useModalDialog(dialog: Ref<HTMLDialogElement | null>, open: Ref<boolean>, dismissible: MaybeRefOrGetter<boolean> = true, animateExit = false) {
	const shown = ref(false);

	async function close(element: HTMLDialogElement): Promise<void> {
		if (animateExit) {
			element.setAttribute('data-closing', '');
			// Reading the animations flushes the style change, so the transitions have started by now.
			const animations = element.getAnimations({ subtree: true });

			if (animations.length) {
				await Promise.race([Promise.allSettled(animations.map((animation) => animation.finished)), new Promise((resolve) => setTimeout(resolve, 1000))]);
			}

			// Opened again while it was leaving: it stays.
			if (!element.hasAttribute('data-closing')) {
				return;
			}

			element.removeAttribute('data-closing');
		}

		element.close();
		shown.value = false;
	}

	function sync(value: boolean): void {
		const element = dialog.value;

		if (!element) {
			return;
		}

		if (value) {
			element.removeAttribute('data-closing');
			shown.value = true;

			if (!element.open) {
				element.showModal();
			}
		} else if (element.open) {
			void close(element);
		}
	}

	/*
	 * The admin shell moves the page into its frame after the screens have mounted, and an element
	 * that is moved leaves the top layer: a dialog that was open by then keeps its `open` attribute
	 * but is no longer modal — it sits in the flow of the page, below whatever is fixed. Put it back.
	 * `open` is dropped by hand: `close()` would fire the event that tells the screen it was dismissed.
	 */
	function restore(): void {
		const element = dialog.value;

		if (element && open.value && element.open && !element.matches(':modal')) {
			element.removeAttribute('open');
			element.showModal();
		}
	}

	onMounted(() => {
		sync(open.value);
		document.addEventListener(CONTENT_MOVED, restore);
	});
	onBeforeUnmount(() => document.removeEventListener(CONTENT_MOVED, restore));
	watch(open, sync, { flush: 'post' });

	/*
	 * `closedby` is not in Safari yet. Without it Escape still closes the dialog, and only a click on
	 * the backdrop is lost, so the fallback adds that back — testing the pointer position rather than
	 * the event target, since the dialog is also the target of clicks on its own padding. Press and
	 * release must both be outside, so a text selection that ends on the backdrop does not dismiss.
	 */
	const needsLightDismiss = typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype);
	let pressedOutside = false;

	const outside = (event: PointerEvent): boolean => {
		const rect = dialog.value?.getBoundingClientRect();

		return !!rect && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom);
	};

	return {
		shown,
		handlers: {
			close: () => {
				shown.value = false;
				open.value = false;
			},
			cancel: (event: Event) => {
				// Escape and the back gesture fire `cancel` first, whatever `closedby` says.
				if (!toValue(dismissible)) {
					event.preventDefault();
				} else if (animateExit) {
					event.preventDefault();
					open.value = false;
				}
			},
			pointerdown: (event: PointerEvent) => {
				pressedOutside = needsLightDismiss && outside(event);
			},
			pointerup: (event: PointerEvent) => {
				if (pressedOutside && outside(event) && toValue(dismissible)) {
					open.value = false;
				}

				pressedOutside = false;
			},
		},
	};
}
