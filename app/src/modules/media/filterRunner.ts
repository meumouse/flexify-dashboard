import { applyFiltersToCanvas } from '@/shared/image-editor/filters.js';
import { needsPixelWork, type FilterValues } from './imageEdits';

/**
 * Runs the image adjustments on a block of pixels, in a Web Worker where the browser has one that can
 * draw (`OffscreenCanvas`), and on the page otherwise, after letting it paint what is pending.
 */

/** A job sent to the worker. The pixels travel as a transferred buffer, not a copy. */
export type FilterRequest = { id: number; width: number; height: number; pixels: Uint8ClampedArray<ArrayBuffer>; values: FilterValues };

/** The worker's answer: the adjusted pixels, or why there are none. */
export type FilterResponse = { id: number; pixels?: Uint8ClampedArray<ArrayBuffer>; error?: string };

export interface FilterRunner {
	/**
	 * The adjusted copy of `image`. The image passed in is consumed: its buffer moves to the worker.
	 *
	 * @param image Pixels to adjust.
	 * @param values The adjustments.
	 */
	apply(image: ImageData, values: FilterValues): Promise<ImageData>;
	/** Stop the worker; pending jobs are rejected. */
	dispose(): void;
}

/** Give the page a chance to paint and answer input before a long piece of work. */
export async function yieldToMain(): Promise<void> {
	const scheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;

	if (scheduler?.yield) {
		await scheduler.yield();
	} else {
		await new Promise((resolve) => setTimeout(resolve, 0));
	}
}

/** The same work on the page, for browsers without a worker that can draw. */
async function applyOnPage(image: ImageData, values: FilterValues): Promise<ImageData> {
	await yieldToMain();

	const canvas = document.createElement('canvas');

	canvas.width = image.width;
	canvas.height = image.height;

	const context = canvas.getContext('2d', { willReadFrequently: true });

	if (!context) {
		return image;
	}

	context.putImageData(image, 0, 0);
	applyFiltersToCanvas(canvas, values);

	return context.getImageData(0, 0, image.width, image.height);
}

/** A runner for one editor; dispose it when the editor goes away. */
export function createFilterRunner(): FilterRunner {
	const canUseWorker = typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined';
	let worker: Worker | null = null;
	let next = 1;
	const pending = new Map<number, { resolve: (image: ImageData) => void; reject: (error: Error) => void; width: number; height: number }>();

	function start(): Worker {
		worker = new Worker(new URL('./imageFilters.worker.ts', import.meta.url), { type: 'module' });
		worker.onmessage = (event: MessageEvent<FilterResponse>) => {
			const job = pending.get(event.data.id);

			pending.delete(event.data.id);

			if (!job) {
				return;
			}

			if (event.data.pixels) {
				job.resolve(new ImageData(event.data.pixels, job.width, job.height));
			} else {
				job.reject(new Error(event.data.error ?? 'filter failed'));
			}
		};

		return worker;
	}

	return {
		async apply(image, values) {
			if (!needsPixelWork(values)) {
				return image;
			}

			if (!canUseWorker) {
				return applyOnPage(image, values);
			}

			const id = next++;
			const target = worker ?? start();

			return new Promise<ImageData>((resolve, reject) => {
				pending.set(id, { resolve, reject, width: image.width, height: image.height });
				target.postMessage({ id, width: image.width, height: image.height, pixels: image.data, values } satisfies FilterRequest, [image.data.buffer]);
			});
		},

		dispose() {
			worker?.terminate();
			worker = null;
			pending.forEach((job) => job.reject(new Error('disposed')));
			pending.clear();
		},
	};
}
