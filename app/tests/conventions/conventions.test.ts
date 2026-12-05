import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { __unstable__loadDesignSystem } from '@tailwindcss/node';
import { describe, expect, it } from 'vitest';
import {
	SOURCE_ROOT,
	accountGeniusLeftovers,
	kebabSvgAttributes,
	nativeControlStyling,
	nativeDateFields,
	offScaleRadii,
	rawControls,
	rawTypeScale,
	screensOnlyAnEntryMounts,
	sourceFiles,
	unprefixedUtilities,
	unpositionedScrollContainers,
	visuallyHiddenTables,
	wordpressMarkupReads,
	type SourceFile,
} from './rules';

/**
 * Each rule runs twice: over deliberate violations, to prove it catches them, and over the real
 * tree, where it must find nothing. AGENTS.md lists the rules and what to use instead.
 */

const tree = sourceFiles();

const screen = (contents: string): SourceFile => ({ path: 'modules/example/Example.vue', contents });

describe('the source walker', () => {
	it('reads the application and skips the static assets', () => {
		const paths = tree.map(({ path }) => path);

		expect(paths.some((path) => path.endsWith('.vue'))).toBe(true);
		expect(paths.some((path) => path.startsWith('assets/'))).toBe(false);
	});
});

describe('screens only their entry can mount', () => {
	it('are caught, and the entries that are not a screen are left alone', () => {
		const violations: SourceFile[] = [
			{ path: 'entries/reports.ts', contents: `mountScreen('fd-reports-page', ReportsApp);` },
			{ path: 'entries/widget.ts', contents: 'createApp(Widget).mount(container);' },
			{ path: 'entries/users.ts', contents: `import { mount } from '@/screens/users';\n\nmount();` },
			{ path: 'entries/app.ts', contents: `mountScreen(container.id, AppShell, { isolate: false, screen: false });` },
			{ path: 'screens/users.ts', contents: `return mountScreen('fd-users-page', UsersApp, options);` },
		];

		expect(screensOnlyAnEntryMounts(violations)).toEqual({
			'mounted in the entry (export mount() from app/src/screens and call it)': ['entries/reports.ts', 'entries/widget.ts'],
		});
	});

	it('do not appear in the application', () => {
		expect(tree.some(({ path }) => path.startsWith('entries/'))).toBe(true);
		expect(screensOnlyAnEntryMounts(tree)).toEqual({});
	});
});

describe('raw controls', () => {
	it('are caught outside the kit', () => {
		const violations = [
			screen('<template><select v-model="value"><option>1</option></select></template>'),
			screen('<template><input type="checkbox" v-model="on" /></template>'),
			screen(`<template><input class="x" type='file' /></template>`),
		];

		expect(rawControls(violations)).toEqual({
			'select (use Select)': ['modules/example/Example.vue'],
			'checkbox (use Checkbox)': ['modules/example/Example.vue'],
			'file (use FileUpload)': ['modules/example/Example.vue'],
		});
	});

	it('are allowed inside the kit', () => {
		expect(rawControls([{ path: 'ui/Select.vue', contents: '<select></select>' }])).toEqual({});
	});

	it('do not appear in the application', () => {
		expect(rawControls(tree)).toEqual({});
	});
});

describe('native date fields', () => {
	it('are caught outside the kit, through Input as much as raw', () => {
		const violations = [screen('<template><Input v-model="day" type="date" /></template>'), screen(`<template><input type='datetime-local' /></template>`)];

		expect(nativeDateFields(violations)).toEqual({
			'date (use DatePicker or DateRangePicker)': ['modules/example/Example.vue'],
			'datetime-local (use DatePicker or DateRangePicker)': ['modules/example/Example.vue'],
		});
	});

	it('do not appear in the application', () => {
		expect(nativeDateFields(tree)).toEqual({});
	});
});

describe('native control styling', () => {
	it('is caught outside the kit', () => {
		expect(nativeControlStyling([screen('<div class="accent-brand-500" />')])).toEqual({ 'accent-brand-500': ['modules/example/Example.vue'] });
	});

	it('does not appear in the application', () => {
		expect(nativeControlStyling(tree)).toEqual({});
	});
});

describe('border radius', () => {
	it('outside the scale is caught, with the value to use instead', () => {
		const offenders = offScaleRadii([screen('<div class="fd:rounded-md fd:p-2" /><div class="fd:rounded" /><div class="fd:sm:rounded-[7px]" />')]);

		expect(Object.keys(offenders).sort()).toEqual(['rounded (use rounded-sm)', 'rounded-[7px]', 'rounded-md (use rounded-lg)']);
	});

	it('inside the scale, on any side, passes', () => {
		expect(offScaleRadii([screen('<div class="fd:rounded-2xl fd:rounded-t-xl fd:rounded-full fd:lg:rounded-lg" />')])).toEqual({});
	});

	it('stays on the scale in the application', () => {
		expect(offScaleRadii(tree)).toEqual({});
	});
});

describe('type scale', () => {
	it('from raw Tailwind is caught, with the token to use instead', () => {
		expect(rawTypeScale([screen('<p class="fd:text-sm fd:text-gray-500 fd:text-left" />')])).toEqual({
			'text-sm (use text-theme-sm)': ['modules/example/Example.vue'],
		});
	});

	it('uses only design system tokens in the application', () => {
		expect(rawTypeScale(tree)).toEqual({});
	});
});

describe('utilities without the fd: prefix', async () => {
	const css = (path: string) => readFileSync(join(SOURCE_ROOT, path), 'utf8');

	// The project's theme without its prefix: the question is whether the bare name is a utility.
	const designSystem = await __unstable__loadDesignSystem(
		[
			'@import "tailwindcss/theme.css" theme(reference);',
			css('assets/css/tailwind.css').replace(/@import [^;]+;/, ''),
			css('ui/styles/theme.css').match(/@theme inline reference[^{]*\{[\s\S]*?\n\}/)?.[0] ?? '',
		].join('\n'),
		{ base: join(SOURCE_ROOT, 'assets/css') },
	);

	const isUtility = (token: string) => {
		try {
			return designSystem.candidatesToCss([token])[0] !== null;
		} catch {
			return false;
		}
	};

	it('are caught in a template and in a script, with a variant or a project token', () => {
		const violations = [
			screen('<div class="fd:flex gap-2 dark:hover:bg-white/5" />'),
			screen("const tone = { success: 'text-ui-success fd:font-medium', danger: 'fd:text-ui-danger' };"),
		];

		expect(Object.keys(unprefixedUtilities(violations, isUtility)).sort()).toEqual([
			'dark:hover:bg-white/5 (use fd:dark:hover:bg-white/5)',
			'gap-2 (use fd:gap-2)',
			'text-ui-success (use fd:text-ui-success)',
		]);
	});

	it('leave alone prefixed classes, our own class names, CSS values and one bare word', () => {
		const files = [
			screen('<div class="fd:flex fd:gap-2 fd-card-html flexify-dashboard-isolation active" />'),
			screen("style.display = 'inline-flex'; const variant = 'outline'; const icon = 'chevron-down'; const event = 'fd:content-moved';"),
			screen('<!-- `sr-only` goes on the wrapper -->\n// `opacity-0` is removed by the transition\n/* `h-full` measures against the card */'),
		];

		expect(unprefixedUtilities(files, isUtility)).toEqual({});
	});

	it('do not appear in the application', () => {
		expect(unprefixedUtilities(tree, isUtility)).toEqual({});
	});
});

describe('visually hidden tables', () => {
	it('are caught when the class is on the table, and pass when it is on a wrapper or the caption', () => {
		const files = [
			{ path: 'charts/Bad.vue', contents: '<table class="fd:sr-only"><caption>Sales</caption></table>' },
			{ path: 'charts/Good.vue', contents: '<div class="fd:sr-only"><table><caption>Sales</caption></table></div>' },
			{ path: 'ui/Table.vue', contents: '<table class="fd:w-full"><caption class="fd:sr-only">Sales</caption></table>' },
		];

		expect(visuallyHiddenTables(files)).toEqual({ 'table.sr-only (wrap the table in a div.sr-only)': ['charts/Bad.vue'] });
	});

	it('do not appear in the application', () => {
		expect(visuallyHiddenTables(tree)).toEqual({});
	});
});

describe('scroll containers that are not positioned', () => {
	it('are caught at any breakpoint, in a template and in a script, and the positioned ones pass', () => {
		const files = [
			{ path: 'modules/Bad.vue', contents: '<ul class="fd:max-h-48 fd:overflow-y-auto"><li><span class="fd:sr-only">Separator</span></li></ul>' },
			{ path: 'modules/Breakpoint.vue', contents: '<div class="fd:p-4 fd:lg:overflow-y-auto" />' },
			{ path: 'ui/Script.vue', contents: "const classes = ['fd:flex fd:overflow-x-scroll', active ? 'fd:font-medium' : ''];" },
			{ path: 'modules/Good.vue', contents: '<ul class="fd:relative fd:max-h-48 fd:overflow-y-auto" /><div class="fd:overflow-hidden" />' },
			{ path: 'ui/Popover.vue', contents: '<dialog class="fd:fixed fd:max-h-[85dvh] fd:overflow-y-auto" />' },
			{ path: 'modules/Comment.vue', contents: '<!-- the "fd:overflow-y-auto" list scrolls inside its card -->' },
		];

		expect(unpositionedScrollContainers(files)).toEqual({
			'overflow-y-auto (add relative to the same element)': ['modules/Bad.vue', 'modules/Breakpoint.vue'],
			'overflow-x-scroll (add relative to the same element)': ['ui/Script.vue'],
		});
	});

	it('do not appear in the application', () => {
		expect(unpositionedScrollContainers(tree)).toEqual({});
	});
});

describe('SVG attributes in kebab case', () => {
	it('are caught, bound or not, and the camel-case and genuinely kebab ones pass', () => {
		const files = [
			{ path: 'charts/Bad.vue', contents: '<svg view-box="0 0 10 10"><path path-length="100" /></svg>' },
			{ path: 'charts/Bound.vue', contents: '<path :path-length="total" />' },
			{ path: 'charts/Good.vue', contents: '<svg viewBox="0 0 10 10"><path pathLength="100" stroke-dasharray="50 100" stroke-linecap="round" /></svg>' },
		];

		expect(kebabSvgAttributes(files)).toEqual({
			'view-box (use viewBox)': ['charts/Bad.vue'],
			'path-length (use pathLength)': ['charts/Bad.vue', 'charts/Bound.vue'],
		});
	});

	it('do not appear in the application', () => {
		expect(kebabSvgAttributes(tree)).toEqual({});
	});
});

describe('Account Genius leftovers', () => {
	it('are caught: the ag: prefix, --ag-* variables and ag- ids', () => {
		expect(accountGeniusLeftovers([screen('<div class="ag:flex ag:bg-(--ag-card-bg)" />'), screen("const id = `ag-tabs-${useId()}`; const key = Symbol('ag-field');")])).toEqual({
			'ag: prefix': ['modules/example/Example.vue'],
			'--ag-* variable': ['modules/example/Example.vue'],
			'ag- id (use fd-)': ['modules/example/Example.vue'],
		});
	});

	it('do not remain in the application', () => {
		expect(accountGeniusLeftovers(tree)).toEqual({});
	});
});

describe('WordPress markup reads', () => {
	it('are caught', () => {
		const violations = [
			screen("const doc = new DOMParser().parseFromString(html, 'text/html');"),
			screen("document.querySelector('#adminmenu')"),
			screen("document.querySelectorAll('.notice')"),
		];

		expect(Object.keys(wordpressMarkupReads(violations)).sort()).toEqual(['#adminmenu', '.notice', 'DOMParser']);
	});

	it('do not happen in the application', () => {
		expect(wordpressMarkupReads(tree)).toEqual({});
	});
});
