import { computed, ref } from 'vue';

/**
 * The rows picked for a bulk action, among the ones on screen.
 *
 * @param visible Ids of the rows shown now; "all" means all of these, never rows of another page.
 */
export function useSelection(visible: () => number[]) {
	const selected = ref<number[]>([]);

	const all = computed({
		get: () => visible().length > 0 && visible().every((id) => selected.value.includes(id)),
		set: (value: boolean) => (selected.value = value ? [...visible()] : []),
	});

	function toggle(id: number, value: boolean): void {
		const rest = selected.value.filter((entry) => entry !== id);

		selected.value = value ? [...rest, id] : rest;
	}

	function clear(): void {
		selected.value = [];
	}

	return { selected, all, toggle, clear, isSelected: (id: number) => selected.value.includes(id) };
}
