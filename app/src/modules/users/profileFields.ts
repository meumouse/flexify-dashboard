/**
 * The fields a site adds to its users' profiles, and how complete a profile is: the shapes
 * `flexify-dashboard/v1/user-fields` and `users/{id}/fields` answer with, and the arithmetic of the
 * screen that edits them.
 */

/** The field types, by the names the server stores. */
export const FIELD_TYPES = ['text', 'textarea', 'number', 'email', 'tel', 'url', 'date', 'select', 'toggle'] as const;

/** One of {@link FIELD_TYPES}. */
export type FieldType = (typeof FIELD_TYPES)[number];

/** One choice of a `select` field. */
export interface FieldOption {
	value: string;
	label: string;
}

/** A profile field as the site defines it. */
export interface ProfileField {
	/** The user meta the value is stored in. */
	key: string;
	label: string;
	type: FieldType;
	required: boolean;
	/** Line under the control. */
	hint: string;
	placeholder: string;
	/** The choices of a `select`; empty for every other type. */
	options: FieldOption[];
	/** The user fills it in themself (their profile, and their account with Account Genius). */
	customer: boolean;
}

/** A field with one user's value: a boolean for a `toggle`, text for the rest. */
export interface ProfileFieldValue extends ProfileField {
	value: string | boolean;
}

/** One thing a complete profile has. */
export interface CompletionCheck {
	id: string;
	label: string;
	done: boolean;
}

/** How complete a profile is, as the server counted it. */
export interface Completion {
	percent: number;
	checks: CompletionCheck[];
}

/** What `users/{id}/fields` answers. */
export interface UserFields {
	fields: ProfileFieldValue[];
	completion: Completion;
}

/**
 * A field drawn from its definition rather than written into a screen: a profile field of the site,
 * or an address field WooCommerce and its extensions define. `type` is text because the address
 * fields have types the profile fields do not (`radio`, `checkbox`, `hidden`).
 */
export interface FormFieldShape {
	key: string;
	label: string;
	type: string;
	required: boolean;
	/** Line under the control. */
	hint?: string;
	placeholder: string;
	options: FieldOption[];
	/** How much of the form's row it takes; half when absent. */
	width?: 'half' | 'full';
}

/**
 * A field's value as a person reads it: the label of the chosen option rather than its value, the
 * date in the page's language. `null` when nothing is on file, which the list shows as a dash.
 *
 * @param field The field.
 * @param value Its value.
 * @param text Words for a switch that is on and one that is off.
 */
export function displayValue(field: FormFieldShape, value: string | boolean | null | undefined, text: { yes: string; no: string }): string | null {
	if (field.type === 'toggle' || field.type === 'checkbox') {
		return value === true || value === '1' ? text.yes : text.no;
	}

	const raw = String(value ?? '').trim();

	if (raw === '') {
		return null;
	}

	if (field.options.length) {
		return field.options.find((option) => option.value === raw)?.label ?? raw;
	}

	if (field.type === 'date') {
		const date = new Date(`${raw}T00:00:00`);

		return Number.isNaN(date.getTime()) ? raw : new Intl.DateTimeFormat(document.documentElement.lang || undefined, { dateStyle: 'medium' }).format(date);
	}

	return raw;
}

/** A field with nothing filled in, for the "Add field" dialog. */
export function emptyField(): ProfileField {
	return { key: '', label: '', type: 'text', required: false, hint: '', placeholder: '', options: [], customer: true };
}

/**
 * A meta key out of a label: `Data de nascimento` gives `data_de_nascimento`. The server accepts
 * lowercase letters, numbers and underscores, and refuses a key that starts with an underscore.
 *
 * @param label The field's label.
 */
export function keyFromLabel(label: string): string {
	return label
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '_')
		.replace(/^_+|_+$/g, '');
}

/**
 * The choices of a list, written one per line.
 *
 * @param text What the textarea holds.
 */
export function optionsFromText(text: string): FieldOption[] {
	const seen = new Set<string>();

	return text
		.split('\n')
		.map((line) => line.trim())
		.filter((line) => line !== '' && !seen.has(line) && Boolean(seen.add(line)))
		.map((line) => ({ value: line, label: line }));
}

/**
 * The choices of a list as the textarea shows them.
 *
 * @param options The stored choices.
 */
export function optionsToText(options: FieldOption[]): string {
	return options.map((option) => option.label).join('\n');
}

/**
 * The list with one field moved a step up or down. A move past either end changes nothing.
 *
 * @param fields The fields, in order.
 * @param index Which one moves.
 * @param step `-1` for up, `1` for down.
 */
export function moveField<T>(fields: T[], index: number, step: -1 | 1): T[] {
	const target = index + step;

	if (index < 0 || index >= fields.length || target < 0 || target >= fields.length) {
		return fields;
	}

	const moved = [...fields];

	[moved[index], moved[target]] = [moved[target]!, moved[index]!];

	return moved;
}

/**
 * The values of a user's fields, by key: what the form edits and what the route takes back.
 *
 * @param fields The fields with their values.
 */
export function valuesOf(fields: ProfileFieldValue[]): Record<string, string | boolean> {
	return Object.fromEntries(fields.map((field) => [field.key, field.type === 'toggle' ? field.value === true : String(field.value ?? '')]));
}

/**
 * The labels of what a profile still lacks, in the order the checks come.
 *
 * @param completion The profile's completion.
 */
export function missingLabels(completion: Completion): string[] {
	return completion.checks.filter((check) => !check.done).map((check) => check.label);
}
