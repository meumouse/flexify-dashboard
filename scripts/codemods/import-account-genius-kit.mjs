/**
 * Bring the Account Genius UI kit into the Flexify Dashboard app.
 *
 *   node scripts/codemods/import-account-genius-kit.mjs <path to wc-account-genius>
 *
 * The kit was written to live inside someone else's page: every class carries the `ag:` Tailwind
 * prefix, and every colour reads a component variable (`--ag-button-primary-bg`) that the Account
 * Genius PHP prints from its appearance settings. Here the kit is ours and the page is ours, so this
 * script copies the files and rewrites them mechanically instead of retyping them:
 *
 *   - strips the `ag:` prefix;
 *   - renames `--ag-*` variables to `--fd-ui-*` and writes their defaults (from Component_Schema.php)
 *     to `app/src/ui/styles/components.css`, so the kit stays restylable through variables;
 *   - renames the kit's semantic colour utilities (`bg-primary`, `text-muted`…) to `ui-*` names,
 *     because the Flexify theme already has `primary`/`muted` with other meanings (shadcn style);
 *   - replaces radius variables and raw Tailwind type sizes with the design system scale;
 *   - rewrites import paths to the Flexify layout (`@/ui`, `@/composables`, `@/core`, `@/charts`);
 *   - renames `data-ag-*` attributes and `ag-*` animations to `fd-*`.
 *
 * Anything it cannot map is reported and fails the run, so nothing slips through half-converted.
 * Re-running it overwrites the copied files; edits made to them afterwards are lost, which is why it
 * is meant to run once, at import time, and stay in the repository as the record of what was done.
 */

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const source = process.argv[2];

if (!source || !existsSync(join(source, 'app/src/shared'))) {
	console.error('Usage: node scripts/codemods/import-account-genius-kit.mjs <path to wc-account-genius>');
	process.exit(1);
}

const pluginRoot = resolve(import.meta.dirname, '../..');
const appSrc = join(pluginRoot, 'app/src');
const agShared = join(source, 'app/src/shared');

/** Customer-panel pieces that have no place in an admin panel. */
const EXCLUDED = new Set([
	'AddressCard.vue',
	'CreditCard.vue',
	'CreditCard.test.ts',
	'OrderCard.vue',
	'OrderItems.vue',
	'OrderRow.vue',
	'OrderTotals.vue',
	'OrderTracker.vue',
	'PaymentMethodCard.vue',
	'InvoiceItem.vue',
	'DownloadItem.vue',
	'CardForm.vue',
	'PhoneInput.vue',
	'OtpInput.vue',
	'Rating.vue',
	'RatingInput.vue',
	'Carousel.vue',
	'SessionItem.vue',
]);

/** Chart components move to their own layer. */
const CHARTS = new Set(['ChartArea.vue', 'ChartBar.vue', 'ChartDonut.vue', 'Sparkline.vue']);

/** [source folder under shared/, destination under app/src/, file filter]. */
const COPIES = [
	['ui', 'ui', (file) => !EXCLUDED.has(file) && !CHARTS.has(file)],
	['ui', 'charts', (file) => CHARTS.has(file)],
	['icons', 'ui/icons', (file) => ['Icon.vue', 'registry.ts', 'types.ts'].includes(file)],
	['composables', 'composables', () => true],
	['api', 'core/api', () => true],
	['i18n', 'core/i18n', () => true],
	['charts', 'charts', () => true],
];

/* ------------------------------------------------------------------------------------------------ */

/** Radius variables → the design system scale (AGENTS.md, section 5). */
const RADIUS = {
	'rounded-control': 'rounded-lg',
	'rounded-card': 'rounded-2xl',
	'rounded-(--ag-card-radius)': 'rounded-2xl',
	'rounded-b-(--ag-card-radius)': 'rounded-b-2xl',
	'rounded-(--ag-radius-badge)': 'rounded-full',
	'rounded-(--ag-badge-radius)': 'rounded-full',
	'rounded-(--ag-input-radius)': 'rounded-lg',
	'rounded-(--ag-button-radius)': 'rounded-lg',
	'rounded-(--ag-nav-item-radius)': 'rounded-lg',
	'rounded-(--ag-tooltip-radius)': 'rounded-lg',
	'rounded-(--ag-dropdown-radius)': 'rounded-2xl',
	'rounded-(--ag-toast-radius)': 'rounded-xl',
	'rounded-(--ag-notice-radius)': 'rounded-xl',
	'rounded-(--ag-modal-radius)': 'rounded-2xl',
	'rounded-t-(--ag-modal-radius)': 'rounded-t-2xl',
	'rounded-t-(--ag-drawer-radius)': 'rounded-t-2xl',
	'rounded-(--ag-metric-icon-radius)': 'rounded-xl',
	'rounded-(--ag-avatar-radius)': 'rounded-full',
	'rounded-[calc(var(--ag-radius-control)-2px)]': 'rounded-lg',
	'rounded-[calc(var(--ag-input-radius)/2)]': 'rounded-sm',
	'rounded-[calc(var(--ag-input-radius)-2px)]': 'rounded-lg',
	'rounded-[calc(var(--ag-dropdown-radius)-4px)]': 'rounded-lg',
	rounded: 'rounded-sm',
};

/** Raw Tailwind type sizes → the design system tokens. */
const TYPE = {
	'text-[9px]': 'text-theme-2xs',
	'text-[11px]': 'text-theme-2xs',
	'text-[0.6875rem]': 'text-theme-2xs',
	'text-xs': 'text-theme-xs',
	'text-[0.8125rem]': 'text-theme-xs',
	'text-sm': 'text-theme-sm',
	'text-[0.9375rem]': 'text-theme-sm',
	'text-[15px]': 'text-theme-sm',
	'text-base': 'text-theme-md',
	'text-lg': 'text-theme-lg',
	'text-xl': 'text-theme-xl',
	'text-2xl': 'text-title-xs',
	'text-[1.75rem]': 'text-title-sm',
};

/** The kit's semantic colours, which become `ui-*` utilities backed by `--fd-ui-color-*`. */
const COLORS = [
	'primary-hover',
	'primary-contrast',
	'primary',
	'secondary-hover',
	'secondary-contrast',
	'secondary',
	'background',
	'surface-muted',
	'surface',
	'text',
	'muted',
	'border',
	'success-soft',
	'warning-soft',
	'danger-soft',
	'info-soft',
	'success',
	'warning',
	'danger',
	'info',
];

const COLOR_UTILITY = new RegExp(
	`(?<![\\w-])(bg|text|border(?:-[trblxyse])?|ring|ring-offset|outline|fill|stroke|from|via|to|divide|placeholder|decoration|accent|caret|shadow)-(${COLORS.join('|')})(?=[/\\s"'\`\\]]|$)`,
	'g',
);

const problems = [];

/** Rewrite one class token (prefix already stripped). */
function rewriteToken(token) {
	// Variants (`hover:`, `sm:`, `dark:`) stay in front of the utility.
	const at = token.lastIndexOf(':') + 1;
	const variants = token.slice(0, at);
	const utility = token.slice(at);

	if (RADIUS[utility]) {
		return variants + RADIUS[utility];
	}

	if (/^rounded/.test(utility) && /--ag-|^rounded-(md|3xl)$|\[/.test(utility)) {
		problems.push(`unmapped radius: ${token}`);
	}

	if (TYPE[utility]) {
		return variants + TYPE[utility];
	}

	if (/^text-\[(?!length:|color:|var\()/.test(utility) && !/cqw/.test(utility)) {
		problems.push(`unmapped type size: ${token}`);
	}

	return token;
}

/** Every rewrite, in order. */
function transform(text, file, destination) {
	let out = text;

	// 1. Classes: strip the prefix and rewrite radius and type tokens one by one. Tests select by
	// class too, where the colon is escaped (`'.ag\\:sr-only'`).
	out = out.replace(/\.ag\\\\:/g, '.');
	out = out.replace(/(?<![\w-])ag:([^\s"'`]+)/g, (_, rest) => rewriteToken(rest));

	// 2. Semantic colour utilities → ui-* (after the prefix is gone).
	out = out.replace(COLOR_UTILITY, (_, kind, color) => `${kind}-ui-${color}`);

	// 3. Variables, attributes, animations, portal ids.
	out = out
		.replace(/--ag-/g, '--fd-ui-')
		.replace(/data-ag-/g, 'data-fd-')
		.replace(/dataset\.ag([A-Z])/g, 'dataset.fd$1')
		.replace(/animate-ag-/g, 'animate-fd-')
		.replace(/(['"`])ag-portal/g, '$1fd-portal');

	// 4. Imports.
	out = out
		.replace(/@\/shared\/ui\/(ChartArea|ChartBar|ChartDonut|Sparkline)\.vue/g, '@/charts/$1.vue')
		.replace(/@\/shared\/ui\//g, '@/ui/')
		.replace(/@\/shared\/icons\//g, '@/ui/icons/')
		.replace(/@\/shared\/composables\//g, '@/composables/')
		.replace(/@\/shared\/api\//g, '@/core/api/')
		.replace(/@\/shared\/i18n/g, '@/core/i18n')
		.replace(/@\/shared\/charts\//g, '@/charts/');

	// Relative imports crossing the ui ↔ charts split.
	if (destination === 'ui') {
		out = out.replace(/from '\.\/(ChartArea|ChartBar|ChartDonut|Sparkline)\.vue'/g, "from '@/charts/$1.vue'");
	}

	if (destination === 'charts' && file.endsWith('.vue')) {
		out = out.replace(/from '\.\/(?!ChartArea|ChartBar|ChartDonut|Sparkline|scale)([\w.]+)'/g, "from '@/ui/$1'");
	}

	if (/@\/shared\//.test(out)) {
		problems.push(`${destination}/${file}: import left under @/shared: ${out.match(/@\/shared\/[\w/.]+/)[0]}`);
	}

	return out;
}

/* ------------------------------------------------------------------------------------------------ */

let copied = 0;

for (const [from, to, keep] of COPIES) {
	const directory = join(agShared, from);
	const target = join(appSrc, to);

	mkdirSync(target, { recursive: true });

	for (const file of readdirSync(directory)) {
		if (!keep(file)) {
			continue;
		}

		const contents = readFileSync(join(directory, file), 'utf8');

		writeFileSync(join(target, file), transform(contents, file, to));
		copied++;
	}
}

/* ------------------------------------------------------------------------------------------------ */

/**
 * Component variables: every `$this->prop( 'key', 'type', label, 'default' )` of Component_Schema,
 * except the radii (the kit now uses the scale classes above). `{color.primary}` references a global
 * token, which `ui/styles/theme.css` maps to the Flexify palette.
 */
const schema = readFileSync(join(source, 'admin/src/Appearance/Component_Schema.php'), 'utf8');
const lines = [];
let component = null;

for (const line of schema.split(/\r?\n/)) {
	const opens = line.match(/^\t{3}'([\w-]+)'\s*=>\s*array\(/);

	if (opens) {
		component = opens[1];
		lines.push(`\t/* ${component} */`);
		continue;
	}

	const prop = line.match(/\$this->prop\(\s*'([\w.-]+)',\s*'(\w+)',\s*__\([^)]*\),\s*'([^']*)'/);

	if (!prop || !component || prop[2] === 'length' && prop[1].endsWith('radius')) {
		continue;
	}

	const value = prop[3].replace(/\{([\w-]+)\.([\w-]+)\}/g, 'var(--fd-ui-$1-$2)');

	lines.push(`\t--fd-ui-${component}-${prop[1].replace(/\./g, '-')}: ${value};`);
}

mkdirSync(join(appSrc, 'ui/styles'), { recursive: true });
writeFileSync(
	join(appSrc, 'ui/styles/components.css'),
	`/*
 * Component variables of the kit, generated by scripts/codemods/import-account-genius-kit.mjs from
 * the Account Genius Component_Schema. Each component reads its colours, weights and paddings from
 * here, and each default points at a global token of ui/styles/theme.css, so restyling the panel
 * (accent colour, dark mode) is a change of variables, not of classes.
 *
 * Declared on .dark as well as :root: a custom property that reads another one is resolved where it
 * is declared, so on :root alone these would keep the light values even under <body class="dark">.
 */
:root,
.dark {
${lines.join('\n')}
}
`,
);

/* ------------------------------------------------------------------------------------------------ */

// The Boxicons catalog build plugin and its test.
for (const file of ['boxicons-catalog.ts', 'boxicons-catalog.test.ts']) {
	const from = join(source, 'app/build', file);

	if (existsSync(from)) {
		copyFileSync(from, join(pluginRoot, 'app/build', file));
		copied++;
	}
}

console.log(`Copied and rewrote ${copied} files; ${lines.length} component variables.`);

if (problems.length) {
	console.error(`\n${problems.length} things the codemod could not map:\n - ${[...new Set(problems)].join('\n - ')}`);
	process.exit(1);
}

