import { applyFiltersToCanvas } from '@/shared/image-editor/filters.js';
import type { FilterRequest, FilterResponse } from './filterRunner';

/**
 * The pixel work of the image editor, away from the page: a full-size photo is tens of millions of
 * pixel operations, seconds during which the page could not answer a tap.
 *
 * The shared routines were written for the page and ask `document` for scratch canvases when they
 * blur. A worker has no document, so it gets one that hands out offscreen canvases, which have the
 * same 2D context. Nothing else of the document is used.
 */

/** The worker's global, typed by hand: the project compiles against the DOM library, not the worker one. */
const scope = self as unknown as {
	document?: { createElement: (tag: string) => OffscreenCanvas };
	onmessage: ((event: MessageEvent<FilterRequest>) => void) | null;
	postMessage: (message: FilterResponse, transfer?: Transferable[]) => void;
};

scope.document ??= { createElement: () => new OffscreenCanvas(1, 1) };

scope.onmessage = (event: MessageEvent<FilterRequest>) => {
	const { id, width, height, pixels, values } = event.data;
	const canvas = new OffscreenCanvas(width, height);
	const context = canvas.getContext('2d', { willReadFrequently: true });

	if (!context) {
		scope.postMessage({ id, error: 'no-context' } satisfies FilterResponse);

		return;
	}

	try {
		context.putImageData(new ImageData(pixels, width, height), 0, 0);
		applyFiltersToCanvas(canvas as unknown as HTMLCanvasElement, values);

		const result = context.getImageData(0, 0, width, height).data;

		scope.postMessage({ id, pixels: result } satisfies FilterResponse, [result.buffer]);
	} catch (error) {
		scope.postMessage({ id, error: error instanceof Error ? error.message : String(error) } satisfies FilterResponse);
	}
};
