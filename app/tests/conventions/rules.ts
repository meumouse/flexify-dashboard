import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/**
 * Project-wide conventions, checked by reading the source as text.
 *
 * Some rules cannot be checked by rendering a component: "no raw control outside the kit",
 * "no border radius outside the scale", "never read WordPress markup". Each rule here is a pure
 * function from files to offenders, so the same function runs over the real tree and over a
 * handful of deliberate violations — the second run is the proof that the rule catches anything
 * at all (a rule that scans the wrong tree passes without looking at a single file).
 */

export type SourceFile = {
	/** Path relative to `app/src`, which is how a failure should name the file. */
	path: string;
	contents: string;
};

/** What a rule found: offending token (with the fix, when there is one) → files. */
export type Offenders = Record<string, string[]>;

export const SOURCE_ROOT = join(import.meta.dirname, '../../src');

/** Directories that hold no application code (fonts, images, the Tailwind entry). */
const SKIPPED = ['assets'];

const SOURCE_FILE = /\.(vue|ts|js)$/;
const TEST_FILE = /\.test\.ts$/;

const walk = (directory: string): string[] =>
	readdirSync(directory).flatMap((entry) => {
		const path = join(directory, entry);

		if (statSync(path).isDirectory()) {
			return walk(path);
		}

		return SOURCE_FILE.test(entry) && !TEST_FILE.test(entry) ? [path] : [];
	});

/** Every source file of the Vue application, tests excluded. */
export const sourceFiles = (root: string = SOURCE_ROOT): SourceFile[] =>
	readdirSync(root)
		.filter((entry) => !SKIPPED.includes(entry))
		.flatMap((entry) => {
			const path = join(root, entry);

			return statSync(path).isDirectory() ? walk(path) : SOURCE_FILE.test(entry) && !TEST_FILE.test(entry) ? [path] : [];
		})
		.map((path) => ({ path: relative(root, path).split(sep).join('/'), contents: readFileSync(path, 'utf8') }));

/**
 * The string literals in a file, which is where Tailwind classes live — in a script as much as in
 * a template attribute (`class="…"` is a double-quoted literal to this regular expression).
 *
 * Scanning the whole file would also match prop names and identifiers. Interpolations inside a
 * template literal come back as part of the text; a class never spans one.
 */
export const stringLiterals = (contents: string): string[] =>
	[...contents.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)].map((match) => match[1] ?? match[2] ?? match[3] ?? '');

const collect = (files: SourceFile[], find: (file: SourceFile) => string[]): Offenders => {
	const found = new Map<string, Set<string>>();

	files.forEach((file) => {
		find(file).forEach((token) => found.set(token, (found.get(token) ?? new Set()).add(file.path)));
	});

	return Object.fromEntries([...found].map(([token, paths]) => [token, [...paths].sort()]));
};

/** The kit: the one place where native controls and their styling may appear. */
const isKit = (path: string) => path.startsWith('ui/');

/* -------------------------------------------------------------------------------------------- */

const RAW_CONTROL = /<(select)\b|<input\b[^>]*\btype=["'](checkbox|radio|range|color|file)["']/g;

const CONTROL_INSTEAD: Record<string, string> = {
	select: 'Select',
	checkbox: 'Checkbox',
	radio: 'RadioGroup',
	range: 'Slider',
	color: 'ColorPicker',
	file: 'FileUpload',
};

/**
 * Raw HTML controls belong to the kit, not to a screen. A native control carries the browser's
 * own look and none of the states the design system draws; wrapped once in a component, every
 * screen gets the same thing.
 */
export const rawControls = (files: SourceFile[]): Offenders =>
	collect(
		files.filter(({ path }) => !isKit(path)),
		({ contents }) =>
			[...contents.matchAll(RAW_CONTROL)].map(([, tag, type]) => {
				const control = (tag ?? type) as string;

				return `${control} (use ${CONTROL_INSTEAD[control]})`;
			}),
	);

const NATIVE_DATE = /\btype=["'](date|datetime-local|month|week)["']/g;

/**
 * A date asked for with the browser's own field, through `Input` or a raw `<input>`. Its calendar is
 * the browser's: another look, the browser's language instead of the panel's, and no periods. The
 * kit has `DatePicker` for a day (and a time) and `DateRangePicker` for a period.
 */
export const nativeDateFields = (files: SourceFile[]): Offenders =>
	collect(
		files.filter(({ path }) => !isKit(path)),
		({ contents }) => [...contents.matchAll(NATIVE_DATE)].map(([, type]) => `${type} (use DatePicker or DateRangePicker)`),
	);

/** Styling a native control through a class is the same rule read from the other side. */
export const nativeControlStyling = (files: SourceFile[]): Offenders =>
	collect(
		files.filter(({ path }) => !isKit(path)),
		({ contents }) => stringLiterals(contents).flatMap((literal) => [...literal.matchAll(/\baccent-[a-z]+-\d+\b/g)].map(([token]) => token)),
	);

/* -------------------------------------------------------------------------------------------- */

/** The radii of the design system: `sm` badges, `lg` controls, `xl` blocks, `2xl` cards. */
const RADII = ['sm', 'lg', 'xl', '2xl', 'full', 'none'];

/**
 * Optional side or corner, then the size. The lookbehind skips flags such as `fd-rounded`, and lets
 * a colon through: every utility follows one now (`fd:rounded-lg`, `fd:sm:rounded-lg`).
 */
const RADIUS = /(?<![\w-])rounded(?:-(?:t|r|b|l|s|e|tl|tr|br|bl|ss|se|es|ee))?(?:-([a-z0-9]+|\[[^\]]+\]))?(?![\w-])/g;

/** The raw Tailwind type scale. `text-` also spells colours and alignment, so only sizes count. */
const RAW_TYPE = /(?<![\w-])text-(xs|sm|base|lg|xl|[2-9]xl|\[[^\]]+\])(?![\w-])/g;

const SCALE_INSTEAD: Record<string, string> = {
	'text-xs': 'text-theme-xs',
	'text-sm': 'text-theme-sm',
	'text-base': 'text-theme-md',
	'text-lg': 'text-theme-lg',
	'text-xl': 'text-theme-xl',
	'text-2xl': 'text-title-xs',
	'text-3xl': 'text-title-sm',
	'text-4xl': 'text-title-md',
	'text-5xl': 'text-title-lg',
	'text-[10px]': 'text-theme-2xs',
	rounded: 'rounded-sm',
	'rounded-md': 'rounded-lg',
	'rounded-3xl': 'rounded-2xl',
};

const withFix = (token: string) => (SCALE_INSTEAD[token] ? `${token} (use ${SCALE_INSTEAD[token]})` : token);

/** Border radii outside the four values of the scale. */
export const offScaleRadii = (files: SourceFile[]): Offenders =>
	collect(files, ({ contents }) =>
		stringLiterals(contents).flatMap((literal) =>
			[...literal.matchAll(RADIUS)].filter(([, size]) => !size || !RADII.includes(size)).map(([token]) => withFix(token)),
		),
	);

/** Font sizes from the raw Tailwind scale instead of the design system tokens. */
export const rawTypeScale = (files: SourceFile[]): Offenders =>
	collect(files, ({ contents }) => stringLiterals(contents).flatMap((literal) => [...literal.matchAll(RAW_TYPE)].map(([token]) => withFix(token))));

/* -------------------------------------------------------------------------------------------- */

/** The prefix every utility of ours carries (`@import … prefix(fd)` in `assets/css/tailwind.css`). */
const UTILITY_PREFIX = 'fd:';

/** Words that are a CSS value as often as a class: `display: 'inline-flex'`, an easing in a chart. */
const CSS_VALUES = ['inline-block', 'inline-flex', 'inline-grid', 'inline-table', 'table-cell', 'table-row', 'table-caption', 'list-item', 'line-through', 'break-all', 'flow-root', 'ease-in', 'ease-out', 'ease-in-out', 'ease-linear'];

/** A comment names a class in backticks to explain it, by the name people say: that is not a use. */
const withoutComments = (contents: string) => contents.replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/.*$/gm, '');

/**
 * A Tailwind utility written without the `fd:` prefix. The build only generates prefixed classes, so
 * an unprefixed one draws nothing, and says nothing about it. The prefix is what keeps another
 * plugin's stylesheet from reaching our elements: a third-party `.bg-white { … !important }` beats
 * every layered rule of ours, whatever the layer order, but it never matches `fd:bg-white`.
 *
 * `isUtility` answers whether Tailwind would generate a class for the bare name; the test passes the
 * design system of the project. One bare word (`flex`, `hidden`, `outline`) is skipped: it is a
 * variant name, an icon or a CSS value far more often than a forgotten class.
 */
export const unprefixedUtilities = (files: SourceFile[], isUtility: (token: string) => boolean): Offenders =>
	collect(files, ({ contents }) =>
		stringLiterals(withoutComments(contents))
			.flatMap((literal) => literal.split(/\s+/))
			.filter((token) => /^[a-z!-]/.test(token) && /[-:[]/.test(token) && !token.includes('${'))
			.filter((token) => !token.startsWith(UTILITY_PREFIX) && !token.startsWith(`!${UTILITY_PREFIX}`) && !CSS_VALUES.includes(token))
			.filter(isUtility)
			.map((token) => `${token} (use ${UTILITY_PREFIX}${token})`),
	);

/* -------------------------------------------------------------------------------------------- */

const HIDDEN_TABLE = /<table\b[^>]*\bclass=["'][^"']*(?<![\w-])sr-only(?![\w-])/g;

/**
 * A table hidden with `sr-only` on the table itself. A table ignores `height` and `overflow`, so
 * it keeps its full height while out of flow, and the document scrolls past the end of the page
 * by that much. The class goes on a wrapper, which does clip.
 */
export const visuallyHiddenTables = (files: SourceFile[]): Offenders =>
	collect(files, ({ contents }) => [...contents.matchAll(HIDDEN_TABLE)].map(() => 'table.sr-only (wrap the table in a div.sr-only)'));

/** A scroll container at any breakpoint: `fd:overflow-y-auto`, `fd:lg:overflow-x-scroll`. */
const SCROLLS = /(?<![\w-])overflow(?:-[xy])?-(?:auto|scroll)(?![\w-])/;

const POSITIONED = /(?<![\w-])(?:relative|absolute|fixed|sticky)(?![\w-])/;

/**
 * A scroll container that is not positioned. An absolutely positioned descendant (every `sr-only`
 * label is one) is then placed against an ancestor outside the scroller: it does not scroll with
 * the content, it sits where the unscrolled content would put it, and the document grows to reach
 * it. The page scrolls past its end into nothing, by the height of what the container hides.
 *
 * `relative` on the container keeps them inside. A popover or a modal `<dialog>` is `fixed` by
 * the browser already; it says so in its classes, which changes nothing and satisfies the rule.
 */
export const unpositionedScrollContainers = (files: SourceFile[]): Offenders =>
	collect(files, ({ contents }) =>
		stringLiterals(withoutComments(contents))
			.filter((literal) => SCROLLS.test(literal) && !POSITIONED.test(literal))
			.map((literal) => `${literal.match(SCROLLS)![0]} (add relative to the same element)`),
	);

/* -------------------------------------------------------------------------------------------- */

const SVG_CAMEL_CASE: Record<string, string> = {
	'path-length': 'pathLength',
	'view-box': 'viewBox',
	'preserve-aspect-ratio': 'preserveAspectRatio',
	'gradient-units': 'gradientUnits',
	'gradient-transform': 'gradientTransform',
	'pattern-units': 'patternUnits',
	'text-length': 'textLength',
	'marker-width': 'markerWidth',
	'marker-height': 'markerHeight',
	'std-deviation': 'stdDeviation',
	'clip-path-units': 'clipPathUnits',
	'spread-method': 'spreadMethod',
};

const KEBAB_SVG_ATTRIBUTE = new RegExp(`(?<![\\w-])(?::|v-bind:)?(${Object.keys(SVG_CAMEL_CASE).join('|')})\\s*=`, 'g');

/**
 * An SVG attribute written in kebab case when SVG only reads it in camel case. Vue passes the
 * name through as written, so the browser ignores it without a word: a `path-length` gauge drew
 * its dashes in pixels and broke the arc in two.
 */
export const kebabSvgAttributes = (files: SourceFile[]): Offenders =>
	collect(files, ({ contents }) => [...contents.matchAll(KEBAB_SVG_ATTRIBUTE)].map(([, name]) => `${name} (use ${SVG_CAMEL_CASE[name!]})`));

/* -------------------------------------------------------------------------------------------- */

/**
 * Leftovers of the Account Genius kit, which lived inside someone else's page: a Tailwind prefix
 * (`ag:`), component variables generated by its PHP (`--ag-*`) and its `ag-` ids and injection keys.
 * Here the kit is ours, so none has a reason to exist; a leftover is a class or a colour that
 * silently does nothing, or an id named after another product.
 */
export const accountGeniusLeftovers = (files: SourceFile[]): Offenders =>
	collect(files, ({ contents }) => [
		...stringLiterals(contents).flatMap((literal) => [...literal.matchAll(/(?<![\w-])ag:[a-z[(]/g)].map(() => 'ag: prefix')),
		...[...contents.matchAll(/--ag-[a-z]/g)].map(() => '--ag-* variable'),
		...stringLiterals(contents).flatMap((literal) => [...literal.matchAll(/^ag-[a-z]/g)].map(() => 'ag- id (use fd-)')),
	]);

/* -------------------------------------------------------------------------------------------- */

/**
 * Reading information out of WordPress markup. The interface reads the API (AGENTS.md, section
 * 1): the menu, the toolbar and the notices come from routes or from the JSON the PHP prints.
 * Mounting into an element or moving `#wpcontent` into the shell is not reading, and is allowed.
 */
const WP_MARKUP = /\bDOMParser\b|#adminmenu\b|#wpadminbar\b|['"`]\.(?:notice|update-nag|wrap)\b/g;

/**
 * Entries that are not a screen: the shell around every page, the login (no shell, nobody signed in)
 * and the bar on the public site.
 */
const NOT_SCREEN_ENTRIES = ['entries/app.ts', 'entries/login.ts', 'entries/frontend.ts'];

const MOUNTS_ITSELF = /\b(?:mountScreen|createApp)\s*\(/;

/**
 * A screen mounted by its entry. The shell shows a screen without a page load by calling the
 * `mount()` its module exports (`app/src/screens/<name>.ts`); a screen that only its entry can
 * mount is one the shell has to load a page for.
 */
export const screensOnlyAnEntryMounts = (files: SourceFile[]): Offenders =>
	collect(files, ({ path, contents }) =>
		path.startsWith('entries/') && !NOT_SCREEN_ENTRIES.includes(path) && MOUNTS_ITSELF.test(contents) ? ['mounted in the entry (export mount() from app/src/screens and call it)'] : [],
	);

export const wordpressMarkupReads = (files: SourceFile[]): Offenders =>
	collect(files, ({ contents }) => [...contents.matchAll(WP_MARKUP)].map(([token]) => token.replace(/^['"`]/, '')));
