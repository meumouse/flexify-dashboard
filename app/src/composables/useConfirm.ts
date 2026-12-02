import { defineStore } from 'pinia';
import { shallowRef } from 'vue';

/** What a confirmation asks. */
export interface ConfirmRequest {
	title: string;
	message?: string;
	/** Text of the button that confirms. */
	confirmLabel?: string;
	/** A destructive action: the confirm button is red. */
	danger?: boolean;
}

interface Pending extends ConfirmRequest {
	resolve: (confirmed: boolean) => void;
}

/**
 * The one confirmation open at a time. `ConfirmHost` (in every screen's PageShell) draws it.
 * @internal Screens use `useConfirm()`.
 */
export const useConfirmStore = defineStore('confirm', () => {
	const pending = shallowRef<Pending | null>(null);

	function ask(request: ConfirmRequest): Promise<boolean> {
		// A second question while one is open answers the first with "no": two dialogs are never stacked.
		pending.value?.resolve(false);

		return new Promise<boolean>((resolve) => {
			pending.value = { ...request, resolve };
		});
	}

	function answer(confirmed: boolean): void {
		pending.value?.resolve(confirmed);
		pending.value = null;
	}

	return { pending, ask, answer };
});

/**
 * Ask the user to confirm an action, and wait for the answer — the kit's replacement for
 * `window.confirm` (AGENTS.md, section 4):
 *
 * ```ts
 * const confirm = useConfirm();
 *
 * if (await confirm({ title: __('Delete this order?'), danger: true })) {
 *   await remove();
 * }
 * ```
 *
 * Resolves `true` when confirmed, `false` when cancelled or dismissed.
 */
export function useConfirm(): (request: ConfirmRequest) => Promise<boolean> {
	const store = useConfirmStore();

	return (request) => store.ask(request);
}
