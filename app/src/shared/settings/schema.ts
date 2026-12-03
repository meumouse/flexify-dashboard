/**
 * A settings form described as data: groups of fields, each with a type the form has a control for.
 *
 * WooCommerce builds this from its settings sections and the panel builds it for the WordPress
 * settings screens; the form and the pure rules below are the same for both — what the values start
 * as, what changed, what goes back to the server.
 */

/** A field of a section. `drawn` says whether the panel has a control for its type. */
export interface SettingsField {
	id: string;
	label: string;
	type: string;
	description?: string;
	value: unknown;
	save: { adapter: string; name?: string; initialValue?: unknown };
	options?: { label: string; value: string; image?: string }[];
	customAttributes?: Record<string, unknown>;
	/** Shown only while `controller` holds `value` (or one of the values, for a list). */
	visibility?: { controller: string; value: unknown };
	placeholder?: string;
	disabled?: boolean;
	/** A warning to agree to before a change to this field is saved (an address that can lock the site). */
	confirm?: string;
	drawn: boolean;
}

export interface SettingsGroup {
	id: string;
	title: string;
	description: string;
	fields: SettingsField[];
}

export interface SettingsSchema {
	groups: SettingsGroup[];
}

export type SettingsValues = Record<string, unknown>;

/** Every field of a schema, in order. */
export function schemaFields(schema: SettingsSchema | null): SettingsField[] {
	return schema?.groups.flatMap((group) => group.fields) ?? [];
}

/** The values a schema starts with, by field id. */
export function initialValues(schema: SettingsSchema | null): SettingsValues {
	return Object.fromEntries(schemaFields(schema).map((field) => [field.id, field.value]));
}

/**
 * Whether a field shows, given the values in the form right now. A hidden field keeps its value:
 * hiding is not clearing, and the server stores it as it was.
 */
export function isFieldVisible(field: SettingsField, values: SettingsValues): boolean {
	if (field.type === 'hidden') {
		return false;
	}

	if (!field.visibility) {
		return true;
	}

	const expected = field.visibility.value;
	const current = values[field.visibility.controller];

	return Array.isArray(expected) ? expected.includes(current) : current === expected;
}

/** Whether two field values are the same setting (lists compare by content, not identity). */
export function sameValue(a: unknown, b: unknown): boolean {
	return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** Ids of the fields whose value differs from where the form started. */
export function changedFields(schema: SettingsSchema | null, start: SettingsValues, current: SettingsValues): string[] {
	return schemaFields(schema)
		.filter((field) => !sameValue(start[field.id], current[field.id]))
		.map((field) => field.id);
}

/**
 * The values sent on save: every field the native form would post, changed or not, because
 * a section is saved whole and a missing checkbox reads as "off". Fields that are not
 * options (`save.adapter` other than `form_post`) and fields the panel does not draw are left out —
 * the second kind keeps whatever the classic screen stored.
 */
export function valuesToSave(schema: SettingsSchema | null, values: SettingsValues): SettingsValues {
	return Object.fromEntries(
		schemaFields(schema)
			.filter((field) => field.drawn && isSavedField(field))
			.map((field) => [field.id, values[field.id]]),
	);
}

/**
 * Whether the section's save stores a field. A `{ number, unit }` pair an extension marked as not
 * saved is still stored: WooCommerce's relative date control posts it itself, and so does this form
 * (`StoreSettings::save()` does the same on the server).
 */
export function isSavedField(field: SettingsField): boolean {
	return field.save.adapter === 'form_post' || (field.type === 'relative_date_selector' && field.save.adapter === 'none');
}

/** A relative date setting (`{ number: '3', unit: 'months' }`), whatever form the value came in. */
export function relativeDate(value: unknown): { number: string; unit: string } {
	const raw = (value && typeof value === 'object' ? value : {}) as { number?: unknown; unit?: unknown };

	return { number: raw.number === undefined || raw.number === null ? '' : String(raw.number), unit: typeof raw.unit === 'string' && raw.unit ? raw.unit : 'days' };
}

/**
 * The warnings to agree to before saving: one per changed field that carries a `confirm`, without
 * repeats (two address fields share one warning).
 */
export function confirmationsFor(schema: SettingsSchema | null, start: SettingsValues, current: SettingsValues): string[] {
	const changed = changedFields(schema, start, current);

	return [
		...new Set(
			schemaFields(schema)
				.filter((field) => field.confirm && changed.includes(field.id))
				.map((field) => field.confirm as string),
		),
	];
}
