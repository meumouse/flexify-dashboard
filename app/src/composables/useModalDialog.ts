import { onMounted, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue';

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
 * @param dismissible Whether Escape and a click outside may close it. A dialog that is not
 *                    dismissible (a form with unsaved changes) closes only through its own controls.
 */
export function useModalDialog(dialog: Ref<HTMLDialogElement | null>, open: Ref<boolean>, dismissible: MaybeRefOrGetter<boolean> = true) {
	function sync(value: boolean): void {
		const element = dialog.value;

		if (!element) {
			return;
		}

		if (value && !element.open) {
			element.showModal();
		} else if (!value && element.open) {
			element.close();
		}
	}

	onMounted(() => sync(open.value));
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
		handlers: {
			close: () => {
				open.value = false;
			},
			cancel: (event: Event) => {
				// Escape and the back gesture fire `cancel` first, whatever `closedby` says.
				if (!toValue(dismissible)) {
					event.preventDefault();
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
