import { describe, expect, it } from 'vitest';
import {
	accountGeniusLeftovers,
	kebabSvgAttributes,
	nativeControlStyling,
	nativeDateFields,
	offScaleRadii,
	rawControls,
	rawTypeScale,
	screensOnlyAnEntryMounts,
	sourceFiles,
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
		const offenders = offScaleRadii([screen('<div class="rounded-md p-2" /><div class="rounded" /><div class="rounded-[7px]" />')]);

		expect(Object.keys(offenders).sort()).toEqual(['rounded (use rounded-sm)', 'rounded-[7px]', 'rounded-md (use rounded-lg)']);
	});

	it('inside the scale, on any side, passes', () => {
		expect(offScaleRadii([screen('<div class="rounded-2xl rounded-t-xl rounded-full lg:rounded-lg" />')])).toEqual({});
	});

	it('stays on the scale in the application', () => {
		expect(offScaleRadii(tree)).toEqual({});
	});
});

describe('type scale', () => {
	it('from raw Tailwind is caught, with the token to use instead', () => {
		expect(rawTypeScale([screen('<p class="text-sm text-gray-500 text-left" />')])).toEqual({
			'text-sm (use text-theme-sm)': ['modules/example/Example.vue'],
		});
	});

	it('uses only design system tokens in the application', () => {
		expect(rawTypeScale(tree)).toEqual({});
	});
});

describe('visually hidden tables', () => {
	it('are caught when the class is on the table, and pass when it is on a wrapper or the caption', () => {
		const files = [
			{ path: 'charts/Bad.vue', contents: '<table class="sr-only"><caption>Sales</caption></table>' },
			{ path: 'charts/Good.vue', contents: '<div class="sr-only"><table><caption>Sales</caption></table></div>' },
			{ path: 'ui/Table.vue', contents: '<table class="w-full"><caption class="sr-only">Sales</caption></table>' },
		];

		expect(visuallyHiddenTables(files)).toEqual({ 'table.sr-only (wrap the table in a div.sr-only)': ['charts/Bad.vue'] });
	});

	it('do not appear in the application', () => {
		expect(visuallyHiddenTables(tree)).toEqual({});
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
