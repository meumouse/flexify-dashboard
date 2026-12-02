import type { WidgetFormat } from './types';

/**
 * Reading a declarative widget's values out of a REST answer, and writing them out.
 *
 * Pure functions: a widget describes where its figures are (`totals.revenue`) and how they read
 * (`money`), and these turn that into text. A path that leads nowhere gives `undefined`, which the
 * renderers show as a dash — a plugin that changes its answer degrades a figure, not the dashboard.
 */

/** The value at a dot path (`a.b.0.c`); `''` is the answer itself. */
export const valueAt = (source: unknown, path: string): unknown =>
	path === ''
		? source
		: path.split('.').reduce<unknown>((current, key) => (current !== null && typeof current === 'object' ? (current as Record<string, unknown>)[key] : undefined), source);

/** The list at a path, or an empty list for anything else. */
export const listAt = (source: unknown, path: string): unknown[] => {
	const value = valueAt(source, path);

	return Array.isArray(value) ? value : [];
};

/**
 * A value as text.
 *
 * @param value The raw value.
 * @param format How it reads; `text` when absent.
 * @param currency ISO currency of `money` values.
 * @param locale Language of the page.
 */
export const formatValue = (value: unknown, format: WidgetFormat = 'text', currency = 'USD', locale?: string): string => {
	if (value === undefined || value === null || value === '') {
		return '—';
	}

	const number = Number(value);

	switch (format) {
		case 'number':
			return Number.isFinite(number) ? number.toLocaleString(locale) : String(value);
		case 'money':
			return Number.isFinite(number) ? new Intl.NumberFormat(locale, { style: 'currency', currency }).format(number) : String(value);
		case 'percent':
			return Number.isFinite(number) ? `${number.toLocaleString(locale, { maximumFractionDigits: 1 })}%` : String(value);
		case 'date': {
			const date = new Date(String(value));

			return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date);
		}
		default:
			return String(value);
	}
};

/** The currency of a widget: a fixed ISO code, or `@path` read from the answer. */
export const currencyOf = (spec: string | undefined, source: unknown): string => {
	if (!spec) {
		return 'USD';
	}

	return spec.startsWith('@') ? String(valueAt(source, spec.slice(1)) ?? 'USD') : spec;
};
