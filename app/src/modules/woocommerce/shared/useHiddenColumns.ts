import { ref, type Ref } from 'vue';

/**
 * Columns the user hid from a list. A per-browser preference, so it lives in local storage and never
 * reaches the server; storage can be unavailable (private mode), and then the choice lasts the visit.
 *
 * @param storageKey Local storage key.
 * @param toggleable The columns that may be hidden; anything else stored is ignored. A function
 *   when the list is not known up front (columns other plugins add arrive with the data).
 */
export function useHiddenColumns(storageKey: string, toggleable: string[] | ((key: string) => boolean)): { hidden: Ref<string[]>; toggle: (key: string) => void } {
	const mayHide = typeof toggleable === 'function' ? toggleable : (key: string) => toggleable.includes(key);
	const hidden = ref<string[]>(read());

	function read(): string[] {
		try {
			const stored: unknown = JSON.parse(window.localStorage.getItem(storageKey) || '[]');

			return Array.isArray(stored) ? stored.filter((key): key is string => typeof key === 'string' && mayHide(key)) : [];
		} catch {
			return [];
		}
	}

	function toggle(key: string): void {
		hidden.value = hidden.value.includes(key) ? hidden.value.filter((item) => item !== key) : [...hidden.value, key];

		try {
			window.localStorage.setItem(storageKey, JSON.stringify(hidden.value));
		} catch {
			// Blocked storage: the choice stays in memory.
		}
	}

	return { hidden, toggle };
}
