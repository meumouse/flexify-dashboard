import type { AcfField, AcfRule, AcfValue, AcfValues } from './types';

/**
 * Conditional logic of Advanced Custom Fields: whether a field shows, given what the other fields
 * hold. The rules are ACF's own, written in the field builder; this follows what its form script
 * does with them, so a field shows here exactly when it shows on the native screen.
 */

/** A value as the text a rule is compared with: a switch is `1` or `0`, like ACF stores it. */
function asText(value: AcfValue | undefined): string {
	if (typeof value === 'boolean') {
		return value ? '1' : '0';
	}

	return typeof value === 'string' ? value : '';
}

/** Whether a field holds anything. An unchecked switch holds nothing. */
function hasValue(value: AcfValue | undefined): boolean {
	if (Array.isArray(value)) {
		return value.length > 0;
	}

	if (typeof value === 'boolean') {
		return value;
	}

	return typeof value === 'string' && value !== '';
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Whether one rule holds.
 *
 * @param rule The rule.
 * @param value What the field the rule looks at holds; `undefined` when it is not in the form.
 */
export function ruleHolds(rule: AcfRule, value: AcfValue | undefined): boolean {
	const list = Array.isArray(value) ? value : null;

	switch (rule.operator) {
		case '==':
			return list ? list.some((item) => same(item, rule.value)) : same(asText(value), rule.value);
		case '!=':
			return !(list ? list.some((item) => same(item, rule.value)) : same(asText(value), rule.value));
		case '==empty':
			return !hasValue(value);
		case '!=empty':
			return hasValue(value);
		case '==contains':
			return list ? list.some((item) => same(item, rule.value)) : asText(value).toLowerCase().includes(rule.value.toLowerCase());
		case '==pattern':
			try {
				return new RegExp(rule.value, 'i').test(asText(value));
			} catch {
				// A pattern the site wrote wrong hides nothing on the native screen either.
				return false;
			}
		// A list is compared by how many it holds, a text by its number.
		case '<':
			return hasValue(value) && (list ? list.length : Number(asText(value))) < Number(rule.value);
		case '>':
			return hasValue(value) && (list ? list.length : Number(asText(value))) > Number(rule.value);
		default:
			return false;
	}
}

/**
 * Whether a field shows: with no rules, always; otherwise when every rule of any group holds.
 *
 * @param field The field.
 * @param lookup What a field holds, by key. A rule may look at a field outside the list the field
 *               is in (a sub field of a group looking at a field of the form), so the caller
 *               decides where to look.
 */
export function isShown(field: Pick<AcfField, 'conditional_logic'>, lookup: (key: string) => AcfValue | undefined): boolean {
	const groups = field.conditional_logic ?? [];

	return groups.length === 0 || groups.some((rules) => rules.every((rule) => ruleHolds(rule, lookup(rule.field))));
}

/**
 * A lookup over the values of a list of fields, falling back to an outer one for a key that is not
 * there.
 *
 * @param values Values of the list the fields are in.
 * @param outer Lookup of the list around it, for a group's sub fields.
 */
export function lookupIn(values: AcfValues, outer?: (key: string) => AcfValue | undefined): (key: string) => AcfValue | undefined {
	return (key) => (key in values ? values[key] : outer?.(key));
}
