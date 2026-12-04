import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanScreen, mountScreen, printBoot } from '../../../tests/screen';
import MediaPage from './MediaPage.vue';
import { createFilterRunner } from './filterRunner';
import { NO_EDITS, NO_FILTERS, cropFromCanvas, filtersOf, fitWithin, hasEdits, keepRatio, needsPixelWork, rectBetween } from './imageEdits';
import { LIBRARY_DEFAULTS, allowedExtensions, fileNameOf, filledFields, formatBytes, libraryParams, sinceDate, typeBreakdown, type MediaItem } from './media';
import { routes } from './routes';

const file = (id: number, name: string, mime: string, size: number): MediaItem => ({
	id,
	slug: name,
	title: { rendered: name, raw: name },
	alt_text: '',
	caption: { rendered: '', raw: '' },
	description: { rendered: '', raw: '' },
	source_url: `https://site.test/uploads/${name}`,
	mime_type: mime,
	date: '2026-09-20T10:00:00',
	modified: '2026-09-20T10:00:00',
	author: 1,
	link: '#',
	media_details: { file: `2026/09/${name}`, filesize: size, width: 1600, height: 1067, sizes: {} },
});

const library = [file(700, 'praia.jpg', 'image/jpeg', 184_320), file(701, 'catalogo.pdf', 'application/pdf', 942_080)];

type Request = { method: string; url: string; body: unknown };

/** Answers the media routes like WordPress would, and records every request. */
function stubFetch(requests: Request[] = []) {
	return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
		const url = new URL(String(input));
		const method = init?.method ?? 'GET';
		const body = init?.body instanceof FormData ? init.body : init?.body ? JSON.parse(String(init.body)) : null;

		requests.push({ method, url: url.toString(), body });

		if (method !== 'GET') {
			return new Response('{}', { status: 200 });
		}

		const single = url.pathname.match(/wp\/v2\/media\/(\d+)$/);

		if (single) {
			return new Response(JSON.stringify(library.find((item) => item.id === Number(single[1]))), { status: 200 });
		}

		if (url.pathname.endsWith('wp/v2/media')) {
			return new Response(JSON.stringify(library), { status: 200, headers: { 'X-WP-Total': String(library.length), 'X-WP-TotalPages': '1' } });
		}

		if (url.pathname.endsWith('media-analytics')) {
			return new Response(JSON.stringify({ total_files: 2, unused_media: 1, file_types: [{ file_type: 'image', count: '1' }] }), { status: 200 });
		}

		return new Response('[]', { status: 200 });
	});
}

const openMedia = async (path = '/') => (await mountScreen(MediaPage, routes, { path })).wrapper;

beforeEach(() => {
	printBoot();
});

afterEach(() => {
	vi.restoreAllMocks();
	cleanScreen();
});

describe('media helpers', () => {
	it('names a file by what it is called on disk', () => {
		expect(fileNameOf(library[0])).toBe('praia.jpg');
	});

	it('writes a size the way a person reads one', () => {
		expect(formatBytes(0)).toBe('—');
		expect(formatBytes(512)).toBe('512 B');
		expect(formatBytes(184_320)).toBe('180.0 KB');
		expect(formatBytes(5_242_880)).toBe('5.0 MB');
	});

	it('counts the library by the kinds its tabs use', () => {
		const counts = typeBreakdown([
			{ file_type: 'image', count: '120' },
			{ file_type: 'application', count: '14' },
			{ file_type: 'text', count: 2 },
			{ file_type: 'video', count: '3' },
			{ file_type: 'model', count: '1' },
		]);

		expect(counts).toEqual({ image: 120, video: 3, audio: 0, document: 16, other: 1 });
	});

	it('asks images by media type and documents by mime type', () => {
		expect(libraryParams({ ...LIBRARY_DEFAULTS, type: 'image' }, 1)).toMatchObject({ media_type: 'image', mime_type: '' });
		expect(libraryParams({ ...LIBRARY_DEFAULTS, type: 'document' }, 1)).toMatchObject({ media_type: '', mime_type: expect.stringContaining('application/pdf') });
		expect(libraryParams({ ...LIBRARY_DEFAULTS, unused: '1', tags: '4,9' }, 2)).toMatchObject({ page: 2, unused: 'true', unused_mode: 'deep', tag_ids: [4, 9] });
	});

	it('turns "uploaded since" into the start of that day', () => {
		expect(sinceDate('all')).toBe('');
		expect(new Date(sinceDate('week', new Date(2026, 9, 8, 15))).getDate()).toBe(1);
	});

	it('leaves out what a bulk edit was not told about', () => {
		expect(filledFields({ title: '', alt_text: 'Praia', caption: '  ', description: '' })).toEqual({ alt_text: 'Praia' });
	});
});

describe('image edits', () => {
	it('centres an image inside the canvas without stretching it', () => {
		expect(fitWithin({ width: 1000, height: 500 }, { width: 900, height: 600 })).toEqual({ x: 0, y: 75, width: 900, height: 450 });
	});

	it('turns a rectangle on the canvas into one in the image', () => {
		// The image fills the canvas's width and is centred vertically, so a selection that starts
		// where the image starts is the top-left corner of the image.
		const crop = cropFromCanvas({ x: 0, y: 75, width: 450, height: 225 }, { width: 1000, height: 500 }, { width: 900, height: 600 });

		expect(crop).toEqual({ x: 0, y: 0, width: 500, height: 250 });
	});

	it('refuses a selection that misses the image', () => {
		expect(cropFromCanvas({ x: 0, y: 0, width: 2, height: 2 }, { width: 1000, height: 500 }, { width: 900, height: 600 })).toBeNull();
	});

	it('builds the same rectangle whichever way it was dragged', () => {
		expect(rectBetween({ x: 10, y: 10 }, { x: 40, y: 50 })).toEqual(rectBetween({ x: 40, y: 50 }, { x: 10, y: 10 }));
	});

	it('keeps the shape when one side is resized', () => {
		expect(keepRatio(800, { width: 1600, height: 1067 }, 'width')).toBe(534);
		expect(keepRatio(534, { width: 1600, height: 1067 }, 'height')).toBe(801);
	});

	it('knows when nothing has been changed, and when the pixels need work', () => {
		expect(hasEdits(NO_EDITS)).toBe(false);
		expect(hasEdits({ ...NO_EDITS, brightness: 10 })).toBe(true);
		expect(hasEdits({ ...NO_EDITS, rotation: 90 })).toBe(true);
		expect(needsPixelWork(NO_FILTERS)).toBe(false);
		expect(needsPixelWork({ ...NO_FILTERS, vignette: 40 })).toBe(false);
		expect(needsPixelWork(filtersOf({ ...NO_EDITS, contrast: -20, rotation: 90 }))).toBe(true);
	});

	it('hands back the pixels untouched when there is nothing to adjust, without a worker', async () => {
		const runner = createFilterRunner();
		const pixels = { width: 1, height: 1, data: new Uint8ClampedArray(4) } as ImageData;

		await expect(runner.apply(pixels, NO_FILTERS)).resolves.toBe(pixels);
		runner.dispose();
	});
});

describe('allowed uploads', () => {
	it('lists the extensions by kind, in the order WordPress has them, and leaves empty kinds out', () => {
		const groups = allowedExtensions({ 'jpg|jpeg|jpe': 'image/jpeg', png: 'image/png', pdf: 'application/pdf', 'txt|asc': 'text/plain', woff2: 'font/woff2' });

		expect(groups).toEqual([
			{ kind: 'image', extensions: ['jpg', 'jpeg', 'jpe', 'png'] },
			{ kind: 'document', extensions: ['pdf', 'txt', 'asc'] },
			{ kind: 'other', extensions: ['woff2'] },
		]);
	});
});

describe('media library', () => {
	it('shows what is in the library', async () => {
		stubFetch();
		const wrapper = await openMedia();

		await vi.waitFor(() => expect(wrapper.text()).toContain('praia.jpg'));
		expect(wrapper.text()).toContain('catalogo.pdf');
	});

	it('asks only for the chosen type', async () => {
		const requests: Request[] = [];

		stubFetch(requests);
		const wrapper = await openMedia();

		await vi.waitFor(() => expect(wrapper.text()).toContain('praia.jpg'));
		await wrapper.findAll('[role="tab"]').find((tab) => tab.text() === 'Images')!.trigger('click');
		await vi.waitFor(() => expect(requests.some((request) => request.url.includes('media_type=image'))).toBe(true));
	});

	it('asks the unused filter of the server, not of the page', async () => {
		const requests: Request[] = [];

		stubFetch(requests);
		const wrapper = await openMedia();

		await vi.waitFor(() => expect(wrapper.text()).toContain('praia.jpg'));
		await wrapper.findAll('button').find((button) => button.text().startsWith('Filters'))!.trigger('click');
		await vi.waitFor(() => expect(wrapper.find('[role="switch"]').exists()).toBe(true));
		await wrapper.find('[role="switch"]').trigger('click');
		await vi.waitFor(() => expect(requests.some((request) => request.url.includes('unused=true') && request.url.includes('unused_mode=deep'))).toBe(true));
	});

	it('sends the files picked in the upload dialog when asked, each on its own row', async () => {
		/** A stand-in XMLHttpRequest: it records what was sent and answers when told to. */
		class FakeXhr {
			static sent: FakeXhr[] = [];
			url = '';
			body: FormData | null = null;
			status = 0;
			response: unknown = null;
			private listeners: Record<string, () => void> = {};
			private progress: ((event: { lengthComputable: boolean; loaded: number; total: number }) => void)[] = [];
			upload = { addEventListener: (_: string, listener: (event: { lengthComputable: boolean; loaded: number; total: number }) => void) => this.progress.push(listener) };

			open(_method: string, url: string): void {
				this.url = url;
			}

			setRequestHeader(): void {}

			addEventListener(type: string, listener: () => void): void {
				this.listeners[type] = listener;
			}

			send(body: FormData): void {
				this.body = body;
				FakeXhr.sent.push(this);
			}

			report(loaded: number, total: number): void {
				this.progress.forEach((listener) => listener({ lengthComputable: true, loaded, total }));
			}

			answer(status: number, response: unknown): void {
				this.status = status;
				this.response = response;
				this.listeners.load?.();
			}
		}

		vi.stubGlobal('XMLHttpRequest', FakeXhr);
		stubFetch();
		document.body.insertAdjacentHTML('beforeend', '<script type="application/json" id="fd-media-page-data">{"allowed_types":{"jpg|jpeg":"image/jpeg","pdf":"application/pdf"},"max_upload_size":2097152}</script>');
		const wrapper = await openMedia();

		await vi.waitFor(() => expect(wrapper.text()).toContain('praia.jpg'));
		await wrapper.findAll('button').find((button) => button.text() === 'Upload')!.trigger('click');
		await vi.waitFor(() => expect(wrapper.find('input[type="file"]').exists()).toBe(true));

		const input = wrapper.find('input[type="file"]');

		// What the server takes is said before anything is picked, and the picker offers only that.
		expect(wrapper.find('[data-fd-allowed-files]').text()).toContain('jpg, jpeg');
		expect(wrapper.find('[data-fd-allowed-files]').text()).toContain('pdf');
		expect(wrapper.text()).toContain('Up to 2.0 MB per file');
		expect(input.attributes('accept')).toBe('.jpg,.jpeg,.pdf');

		const files = [new File(['x'], 'nova.png', { type: 'image/png' }), new File(['y'], 'grande.pdf', { type: 'application/pdf' })];

		Object.defineProperty(input.element, 'files', { value: files, configurable: true });
		await input.trigger('change');

		const phases = () => wrapper.findAll('[data-fd-upload-row]').map((row) => row.attributes('data-fd-phase'));

		// Picked, not sent: a wrong file can still be taken out.
		expect(phases()).toEqual(['ready', 'ready']);
		expect(FakeXhr.sent).toHaveLength(0);

		// The button of the screen opened the dialog; the one in its footer, after it, sends the queue.
		await wrapper.findAll('button').filter((button) => button.text() === 'Upload').at(-1)!.trigger('click');
		await vi.waitFor(() => expect(FakeXhr.sent).toHaveLength(1));

		expect(FakeXhr.sent[0].url).toMatch(/wp\/v2\/media$/);
		expect(FakeXhr.sent[0].body!.get('file')).toBeInstanceOf(File);

		FakeXhr.sent[0].report(1, 2);
		await vi.waitFor(() => expect(wrapper.text()).toContain('Uploading… 50%'));
		FakeXhr.sent[0].report(2, 2);
		await vi.waitFor(() => expect(phases()).toEqual(['processing', 'ready']));

		// One at a time: the second file waits for the answer to the first, and a refusal stays on its row.
		FakeXhr.sent[0].answer(201, { id: 702 });
		await vi.waitFor(() => expect(FakeXhr.sent).toHaveLength(2));
		FakeXhr.sent[1].answer(413, { code: 'too_large', message: 'The file is too large.' });

		await vi.waitFor(() => expect(phases()).toEqual(['done', 'failed']));
		expect(wrapper.text()).toContain('The file is too large.');

		vi.unstubAllGlobals();
	});
});

describe('file details', () => {
	it('saves the alternative text, and only that', async () => {
		const requests: Request[] = [];

		stubFetch(requests);
		const wrapper = await openMedia('/file/700');

		await vi.waitFor(() => expect(wrapper.text()).toContain('Alternative text'));

		const field = wrapper.findAll('[data-fd-component="form-field"]').find((element) => element.text().startsWith('Alternative text'))!;

		await field.find('input').setValue('Uma praia ao pôr do sol');
		await wrapper.findAll('button').find((button) => button.text() === 'Save changes')!.trigger('click');
		await vi.waitFor(() => expect(requests.some((request) => request.method === 'POST')).toBe(true));

		const post = requests.find((request) => request.method === 'POST')!;

		expect(post.url).toContain('wp/v2/media/700');
		expect(post.body).toEqual({ alt_text: 'Uma praia ao pôr do sol' });
	});
});
