import { onBeforeUnmount, onMounted, toValue, type MaybeRefOrGetter } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import { useConfirm } from '@/composables/useConfirm';
import { __ } from '@/core/i18n';
import { onLeaveScreen } from '@/core/leave';

/** How {@link useUnsavedChanges} asks before an edit is lost. */
export interface UnsavedChangesOptions {
	/** What would be lost, in the confirmation shown when leaving the route. */
	message?: string;
	/**
	 * Also ask when leaving the route inside the screen, not only when leaving the page. Off where
	 * the form is not a route of its own, or where saving is what changes the route.
	 */
	confirmRouteLeave?: boolean;
}

/**
 * Keep an edit from being lost: closing the tab, reloading or following a link to another page asks
 * the browser's own question (the only one a page may ask on unload); leaving the route inside the
 * screen, or the screen itself when the shell swaps it without a page load, asks ours.
 *
 * @param dirty Whether there is something to lose right now.
 * @param options The confirmation's message, and whether route changes are guarded.
 */
export function useUnsavedChanges(dirty: MaybeRefOrGetter<boolean>, options: UnsavedChangesOptions = {}): void {
	const { message = __('The changes made here will be lost.'), confirmRouteLeave = true } = options;

	const onBeforeUnload = (event: BeforeUnloadEvent) => {
		if (toValue(dirty)) {
			event.preventDefault();
		}
	};

	const confirm = useConfirm();

	const mayLeave = async (): Promise<boolean> => {
		if (!toValue(dirty)) {
			return true;
		}

		return confirm({ title: __('Discard unsaved changes?'), message, confirmLabel: __('Discard changes'), danger: true });
	};

	let withdraw: (() => void) | undefined;

	onMounted(() => {
		window.addEventListener('beforeunload', onBeforeUnload);
		// The screen being swapped is the page being left: asked whether or not routes are guarded.
		withdraw = onLeaveScreen(mayLeave);
	});

	onBeforeUnmount(() => {
		window.removeEventListener('beforeunload', onBeforeUnload);
		withdraw?.();
	});

	if (confirmRouteLeave) {
		onBeforeRouteLeave(mayLeave);
	}
}
