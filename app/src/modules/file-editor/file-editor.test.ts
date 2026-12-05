import { afterEach, describe, expect, it, vi } from 'vitest';
import { button, typeInto } from '@/modules/users/testing';
import { cleanScreen, mountScreen, printBoot } from '@/../tests/screen';
import FileEditorApp from './FileEditorApp.vue';

// happy-dom has no layout, which CodeMirror measures to draw anything. Here the editor fails to start and
// the screen runs on the textarea it falls back to; CodeMirror itself is driven by the e2e.
vi.mock('@/ui/code/editor', () => ({
	createCodeEditor: () => {
		throw new Error('no layout');
	},
}));

const screen = { type: 'theme', targets: [{ value: 'alpha', label: 'Alpha' }], target: 'alpha', file: '', live: ['alpha'] };
const blank = [{ path: '/', component: { template: '<i />' } }];
const print = (file = '') => printBoot(`<script type="application/json" id="fd-file-editor-page-data">${JSON.stringify({ ...screen, file })}</script>`);
const editor = () => document.querySelector<HTMLTextAreaElement>('[data-testid="editor"] textarea')!;

type Sent = { url: string; method: string; body: Record<string, unknown> | null };

/** Answer the list and one file; a write is answered by `onWrite`. */
function serve(onWrite: () => Response): Sent[] {
	const sent: Sent[] = [];

	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			const url = String(input);
			const method = init?.method ?? 'GET';

			sent.push({ url, method, body: typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null });

			if (method !== 'GET') {
				return onWrite();
			}

			const asked = new URL(url, 'http://site.test').searchParams.get('file');
			const answer = asked ? { files: ['functions.php', 'style.css'], file: asked, content: asked === 'style.css' ? 'body { color: red; }' : '<?php // setup', writable: true } : { files: ['functions.php', 'style.css'] };

			return new Response(JSON.stringify(answer), { status: 200, headers: { 'Content-Type': 'application/json' } });
		}),
	);

	return sent;
}

afterEach(() => {
	// The screen writes what is open in the address, which outlives a test.
	window.history.replaceState(null, '', window.location.pathname);
	vi.unstubAllGlobals();
	cleanScreen();
});

describe('file editor', () => {
	it('opens the stylesheet first, warns, and saves what was typed', async () => {
		const sent = serve(() => new Response(JSON.stringify({ saved: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

		print();
		await mountScreen(FileEditorApp, blank);
		await vi.waitFor(() => expect(editor()?.value).toBe('body { color: red; }'));

		expect(document.querySelector('[data-testid="editor-warning"]')).not.toBeNull();
		expect(document.body.textContent).toContain('This theme is in use');
		expect(button('Update file').disabled).toBe(true);

		typeInto(editor(), 'body { color: blue; }');
		await vi.waitFor(() => expect(button('Update file').disabled).toBe(false));
		button('Update file').click();

		await vi.waitFor(() => expect(sent.some((request) => request.method === 'POST')).toBe(true));
		expect(sent.find((request) => request.method === 'POST')!.body).toEqual({ target: 'alpha', file: 'style.css', content: 'body { color: blue; }' });
		await vi.waitFor(() => expect(button('Update file').disabled).toBe(true));
	});

	it('opens the file the address names, and names in the address the file that is open', async () => {
		serve(() => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }));

		print('functions.php');
		await mountScreen(FileEditorApp, blank);
		await vi.waitFor(() => expect(editor()?.value).toBe('<?php // setup'));
		cleanScreen();

		// With no file asked for, the one the screen picks is written down.
		print();
		await mountScreen(FileEditorApp, blank);
		await vi.waitFor(() => expect(new URLSearchParams(window.location.search).get('file')).toBe('style.css'));
		expect(new URLSearchParams(window.location.search).get('theme')).toBe('alpha');
	});

	it('keeps what was typed and shows what WordPress said when the change breaks the site', async () => {
		serve(() => new Response(JSON.stringify({ code: 'php_error', message: 'Unable to communicate back with site to check for fatal errors. syntax error, unexpected end of file (line 3)', data: { status: 422 } }), { status: 422, headers: { 'Content-Type': 'application/json' } }));

		print();
		await mountScreen(FileEditorApp, blank);
		await vi.waitFor(() => expect(editor()?.value).toBe('body { color: red; }'));

		typeInto(editor(), 'broken');
		await vi.waitFor(() => expect(button('Update file').disabled).toBe(false));
		button('Update file').click();

		await vi.waitFor(() => expect(document.querySelector('[data-testid="editor-failure"]')?.textContent).toContain('line 3'));
		expect(editor().value).toBe('broken');
		expect(button('Update file').disabled).toBe(false);
	});
});
