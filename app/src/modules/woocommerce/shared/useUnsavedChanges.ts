import { onBeforeUnmount, onMounted } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import { useConfirm } from '@/composables/useConfirm';
import { __ } from '@/core/i18n';

/**
 * Keep the user from losing a form with changes: leaving the page asks the browser's own question
 * (the only one a page may ask on unload), and leaving the route inside the screen asks ours.
 *
 * @param dirty Whether there is something to lose right now.
 * @param message What would be lost, for the confirmation.
 */
export function useUnsavedChanges(dirty: () => boolean, message: string): void {
	const confirm = useConfirm();

	const onBeforeUnload = (event: BeforeUnloadEvent) => {
		if (dirty()) {
			event.preventDefault();
		}
	};

	onMounted(() => window.addEventListener('beforeunload', onBeforeUnload));
	onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload));

	onBeforeRouteLeave(async () => {
		if (!dirty()) {
			return true;
		}

		return confirm({ title: __('Discard unsaved changes?'), message, confirmLabel: __('Discard changes'), danger: true });
	});
}
