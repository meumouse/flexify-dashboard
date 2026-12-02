import { defineStore } from 'pinia';
import { shallowRef } from 'vue';

/** What the picker is asked for. */
export type MediaPickerOptions = {
	title?: string;
	/** Label of the button that confirms the choice. */
	button?: string;
	multiple?: boolean;
	/** `image`, `video`, `audio`, `document`, `font`, or an empty string for every file. */
	type?: string;
};

/** What a call site gets back: the shape `wp.media` gave, so screens written for it read the same. */
export type PickedMedia = {
	id: number;
	/** Thumbnail, for previews. */
	src: string;
	/** The full file. */
	url: string;
	title: string;
	alt: string;
};

type Pending = MediaPickerOptions & { resolve: (items: PickedMedia[]) => void };

/**
 * The one picker open at a time; `MediaPickerHost` (in every screen's PageShell) draws it.
 * @internal Screens use `useMediaPicker()`.
 */
export const useMediaPickerStore = defineStore('media-picker', () => {
	const pending = shallowRef<Pending | null>(null);

	function pick(options: MediaPickerOptions = {}): Promise<PickedMedia[]> {
		pending.value?.resolve([]);

		return new Promise<PickedMedia[]>((resolve) => {
			pending.value = { ...options, resolve };
		});
	}

	function settle(items: PickedMedia[]): void {
		pending.value?.resolve(items);
		pending.value = null;
	}

	return { pending, pick, settle };
});

/**
 * Choose files from the media library, with an imperative API — the replacement for `wp.media`, the
 * modal WordPress opens, which was the last piece of someone else's interface inside ours:
 *
 * ```ts
 * const pickMedia = useMediaPicker();
 * const [image] = await pickMedia({ title: __('Product image') });
 * ```
 *
 * Resolves with the chosen files, or an empty list when the picker is closed without a choice.
 */
export function useMediaPicker(): (options?: MediaPickerOptions) => Promise<PickedMedia[]> {
	const store = useMediaPickerStore();

	return (options) => store.pick(options);
}
