import { htmlToText } from '@/core/html';
import { isShown, lookupIn } from './conditionalLogic';
import { CHOICE_TYPES, LAYOUT_TYPES, MEDIA_TYPES, type AcfField, type AcfGroup, type AcfRefs, type AcfValue, type AcfValues } from './types';

/**
 * What a form of Advanced Custom Fields sends when it is saved, and how a stored value reads when
 * it is only shown.
 */

type Lookup = (key: string) => AcfValue | undefined;

const isValues = (value: AcfValue | undefined): value is AcfValues => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether a field holds a value the panel may write. */
export function isWritable(field: AcfField): boolean {
	return field.drawn && !field.disabled && !LAYOUT_TYPES.includes(field.type);
}

/**
 * The values a save sends: those of the fields that are drawn, editable and showing.
 *
 * A field hidden by its conditional logic is left out, as ACF's own form leaves it out: what is
 * stored for it stays, and it is not validated.
 *
 * @param fields Fields of a group (or of a group field).
 * @param values What the form holds for them.
 * @param outer Lookup of the list around this one, for rules that look outside it.
 */
export function payloadOf(fields: AcfField[], values: AcfValues, outer?: Lookup): AcfValues {
	const lookup = lookupIn(values, outer);
	const payload: AcfValues = {};

	for (const field of fields) {
		if (!isWritable(field) || !isShown(field, lookup)) {
			continue;
		}

		const value = values[field.key];

		payload[field.key] = field.type === 'group' ? payloadOf(field.sub_fields ?? [], isValues(value) ? value : {}, lookup) : (value ?? null);
	}

	return payload;
}

/**
 * The groups with something to draw. A group whose every field is of a type the panel does not
 * draw would be an empty card; its fields are named in the notice that sends to the classic screen.
 *
 * @param groups Field groups of an object.
 */
export function drawnGroups(groups: AcfGroup[] | undefined): AcfGroup[] {
	return (groups ?? []).filter((group) => group.fields.some((field) => field.drawn && field.type !== 'tab' && field.type !== 'accordion'));
}

/** Words the summary needs that are the screen's to translate. */
export interface SummaryWords {
	yes: string;
	no: string;
}

/** The label of a choice, or the value itself when it is none of them (a custom choice). */
function choiceLabel(field: AcfField, value: string): string {
	return field.choices?.find((choice) => choice.value === value)?.label ?? value;
}

/**
 * A value as one line of text, for where the form is read and not edited.
 *
 * @param field The field.
 * @param value What it holds.
 * @param words "Yes" and "No", translated.
 * @param refs What the stored ids point at, by field key: without it an id reads as `#id`.
 */
export function displayValue(field: AcfField, value: AcfValue | undefined, words: SummaryWords, refs: AcfRefs = {}): string {
	if (field.type === 'true_false') {
		return value === true ? words.yes : words.no;
	}

	if (field.type === 'password') {
		return typeof value === 'string' && value !== '' ? '••••••••' : '';
	}

	if (field.type === 'group') {
		const values = isValues(value) ? value : {};

		return (field.sub_fields ?? [])
			.filter((sub) => !LAYOUT_TYPES.includes(sub.type))
			.map((sub) => displayValue(sub, values[sub.key], words, refs))
			.filter(Boolean)
			.join(', ');
	}

	if (CHOICE_TYPES.includes(field.type) || MEDIA_TYPES.includes(field.type)) {
		const stored = Array.isArray(value) ? value : typeof value === 'string' && value !== '' ? [value] : [];

		return stored.map((item) => refs[field.key]?.find((ref) => ref.value === item)?.label ?? `#${item}`).join(', ');
	}

	if (field.type === 'link') {
		return isValues(value) ? String(value.title || value.url || '') : '';
	}

	if (Array.isArray(value)) {
		return value.map((item) => choiceLabel(field, item)).join(', ');
	}

	if (typeof value !== 'string' || value === '') {
		return '';
	}

	if (field.choices) {
		return choiceLabel(field, value);
	}

	if (field.type === 'wysiwyg') {
		return htmlToText(value);
	}

	if (field.type === 'date_time_picker') {
		return value.replace('T', ' ');
	}

	return [field.prepend, value, field.append].filter(Boolean).join(' ');
}

/**
 * The fields of a group as label and value pairs: what is on file, for a card that is read before
 * it is edited. Layout fields and fields hidden by their conditional logic are left out.
 *
 * @param fields Fields of the group.
 * @param values What is stored for them.
 * @param words "Yes" and "No", translated.
 * @param refs What the stored ids point at, by field key.
 */
export function summaryOf(fields: AcfField[], values: AcfValues, words: SummaryWords, refs: AcfRefs = {}): { label: string; value: string }[] {
	const lookup = lookupIn(values);

	return fields
		.filter((field) => field.drawn && !LAYOUT_TYPES.includes(field.type) && isShown(field, lookup))
		.map((field) => ({ label: field.label, value: displayValue(field, values[field.key], words, refs) }));
}

/** A copy of the values that the form can change without touching what the query answered. */
export function cloneValues(values: AcfValues): AcfValues {
	return JSON.parse(JSON.stringify(values ?? {})) as AcfValues;
}
