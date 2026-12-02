import { onBeforeUnmount, ref, watch, type Ref } from 'vue';

/**
 * A search box that writes to a filter a moment after the typing stops, so each keystroke is not a
 * request.
 *
 * @param read The filter's current value.
 * @param write Applies the new value.
 * @param delay Milliseconds of quiet before writing.
 */
export function useSearchDraft(read: () => string, write: (value: string) => void, delay = 300): Ref<string> {
	const draft = ref(read());
	let timer: ReturnType<typeof setTimeout> | undefined;

	watch(draft, (value) => {
		clearTimeout(timer);
		timer = setTimeout(() => value !== read() && write(value), delay);
	});

	// The filter changed elsewhere (back gesture, a cleared filter): the box follows it.
	watch(read, (value) => {
		if (value !== draft.value) {
			draft.value = value;
		}
	});

	onBeforeUnmount(() => clearTimeout(timer));

	return draft;
}
