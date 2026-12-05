/**
 * The fields other plugins add to the form of an object, described as data — apart from how they
 * are fetched or drawn (`Rest\ObjectFields`).
 */

export const OBJECT_FIELDS_PAGE = 'flexify-dashboard-object-fields';

/** An object whose form plugins add fields to. */
export interface FieldsTarget {
	scope: 'order-billing' | 'order-shipping' | 'customer' | 'user' | 'term' | 'variation' | 'coupon' | 'product-quick-edit' | 'nav-menu-item' | 'attachment';
	/** The object; 0 for one that does not exist yet. */
	id: number;
	/** The taxonomy of a term. */
	type?: string;
}

export type FieldValue = string | boolean;

/** A field a plugin added to the form. */
export interface ExtensionField {
	id: string;
	type: string;
	label: string;
	description: string;
	placeholder: string;
	/** Shown and never stored: how a locked field presents itself. */
	disabled: boolean;
	options: { value: string; label: string }[];
	attributes: { min?: string; max?: string; step?: string };
	/** Another field of the group and the value it must hold for this one to show. */
	depends_on: Record<string, string>;
	value: FieldValue;
	/** Whether the form has a control for the type; the others are edited on the classic screen. */
	drawn: boolean;
}

export interface ExtensionFieldGroup {
	id: string;
	title: string;
	fields: ExtensionField[];
}

export type FieldValues = Record<string, FieldValue>;

/**
 * The address of the fields page for an object.
 *
 * @param adminUrl The site's `wp-admin/` address.
 * @param nonce The REST nonce of the signed-in user.
 * @param target The object.
 */
export function buildObjectFieldsUrl(adminUrl: string, nonce: string, target: FieldsTarget): string {
	const url = new URL(`${adminUrl}admin.php`);

	url.searchParams.set('page', OBJECT_FIELDS_PAGE);
	url.searchParams.set('_wpnonce', nonce);
	url.searchParams.set('scope', target.scope);
	url.searchParams.set('id', String(target.id));

	if (target.type) {
		url.searchParams.set('type', target.type);
	}

	return url.toString();
}

/**
 * Check what the fields page answered. An error page or a login redirect arrives as something that
 * is not the payload, and then the form simply has no field added to it.
 */
export function readObjectFields(body: unknown): ExtensionFieldGroup[] {
	const groups = (body as { groups?: unknown } | null)?.groups;

	return Array.isArray(groups) ? (groups as ExtensionFieldGroup[]).filter((group) => group && Array.isArray(group.fields) && group.fields.length > 0) : [];
}

/** The values the groups hold, by field id. */
export function valuesOf(groups: ExtensionFieldGroup[]): FieldValues {
	return Object.fromEntries(groups.flatMap((group) => group.fields.map((field) => [field.id, field.value])));
}

/** Whether a field shows, given what the form holds: every field it depends on has the value it asks for. */
export function isShown(field: ExtensionField, values: FieldValues): boolean {
	return Object.entries(field.depends_on ?? {}).every(([id, wanted]) => {
		const held = values[id];

		return (typeof held === 'boolean' ? (held ? 'yes' : 'no') : String(held ?? '')) === String(wanted);
	});
}

/** What a save sends: the fields that are drawn, editable and changed. */
export function changedValues(groups: ExtensionFieldGroup[], values: FieldValues): FieldValues {
	return Object.fromEntries(
		groups.flatMap((group) => group.fields.filter((field) => field.drawn && !field.disabled && values[field.id] !== undefined && values[field.id] !== field.value).map((field) => [field.id, values[field.id] as FieldValue])),
	);
}
