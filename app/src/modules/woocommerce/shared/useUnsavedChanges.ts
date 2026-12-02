import { useUnsavedChanges as guard } from '@/composables/useUnsavedChanges';

/**
 * The store editors' form of the guard in `@/composables/useUnsavedChanges`: the page and the
 * route are both guarded, and the confirmation says what would be lost.
 *
 * @param dirty Whether there is something to lose right now.
 * @param message What would be lost, for the confirmation.
 */
export function useUnsavedChanges(dirty: () => boolean, message: string): void {
	guard(dirty, { message });
}
