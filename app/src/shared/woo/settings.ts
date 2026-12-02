/**
 * WooCommerce → Settings as the panel receives it: the schema WooCommerce builds from a settings
 * section (`LegacySettingsPageAdapter`), printed by `StoreSettings::get_boot()`, and the pure rules
 * the form follows over it — which fields show, what changed, what goes back to the server.
 */

/** A field of a section. `drawn` says whether the panel has a control for its type. */
export interface SettingsField {
	id: string;
	label: string;
	type: string;
	description?: string;
	value: unknown;
	save: { adapter: string; name?: string; initialValue?: unknown };
	options?: { label: string; value: string }[];
	customAttributes?: Record<string, unknown>;
	/** Shown only while `controller` holds `value` (or one of the values, for a list). */
	visibility?: { controller: string; value: unknown };
	placeholder?: string;
	disabled?: boolean;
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

export interface SettingsNavItem {
	id: string;
	label: string;
	url: string;
}

/** What the settings page starts from. */
export interface SettingsBoot {
	tab: string;
	section: string;
	/** `schema` for the generic form, or the name of a view of its own. */
	view: string;
	tabs: SettingsNavItem[];
	sections: SettingsNavItem[];
	schema: SettingsSchema | null;
	/** Values of a view of its own (not settings fields). */
	values: Record<string, unknown> | null;
	classic_url: string;
	ajax_url: string;
	nonce: string;
	/** The shipping zone WooCommerce's link asked for (`zone_id`: a number or `new`), or ''. */
	zone?: string;
	/** The payment gateway a payments section names, or ''. */
	gateway?: string;
	/** The e-mail an e-mails section names (`wc_email_new_order` → `new_order`), or ''. */
	email?: string;
}

/** What a save answers: the section as stored now, and what WooCommerce said about it. */
export interface SettingsSaveResult extends SettingsBoot {
	errors: string[];
	messages?: string[];
}

export type SettingsValues = Record<string, unknown>;

/** A setting as `wc/v3` lists it for a shipping method or a payment gateway. */
export interface ApiSetting {
	id: string;
	label: string;
	description?: string;
	type: string;
	value: unknown;
	default?: unknown;
	tip?: string;
	placeholder?: string;
	options?: Record<string, string>;
}

/**
 * Visibility WooCommerce applies with page scripts instead of schema metadata, for the core fields
 * where hiding the irrelevant ones matters. Field id → controller and the values that show it.
 */
export const CORE_VISIBILITY: Record<string, { controller: string; values: unknown[] }> = {
	woocommerce_all_except_countries: { controller: 'woocommerce_allowed_countries', values: ['all_except'] },
	woocommerce_specific_allowed_countries: { controller: 'woocommerce_allowed_countries', values: ['specific'] },
	woocommerce_specific_ship_to_countries: { controller: 'woocommerce_ship_to_countries', values: ['specific'] },
	woocommerce_email_reply_to_name: { controller: 'woocommerce_email_reply_to_enabled', values: [true] },
	woocommerce_email_reply_to_address: { controller: 'woocommerce_email_reply_to_enabled', values: [true] },
};

/** Every field of a schema, in order. */
export function schemaFields(schema: SettingsSchema | null): SettingsField[] {
	return schema?.groups.flatMap((group) => group.fields) ?? [];
}

/** The values a schema starts with, by field id. */
export function initialValues(schema: SettingsSchema | null): SettingsValues {
	return Object.fromEntries(schemaFields(schema).map((field) => [field.id, field.value]));
}

/**
 * Whether a field shows, given the values in the form right now. A field hidden by WooCommerce's
 * metadata or by `CORE_VISIBILITY` keeps its value: hiding is not clearing, and the server stores it
 * as it was.
 */
export function isFieldVisible(field: SettingsField, values: SettingsValues): boolean {
	if (field.type === 'hidden') {
		return false;
	}

	if (field.visibility) {
		const expected = field.visibility.value;
		const current = values[field.visibility.controller];

		if (Array.isArray(expected) ? !expected.includes(current) : current !== expected) {
			return false;
		}
	}

	const rule = CORE_VISIBILITY[field.id];

	return !rule || rule.values.includes(values[rule.controller]);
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
 * WooCommerce saves a section whole and reads a missing checkbox as "off". Fields that are not
 * options (`save.adapter` other than `form_post`) and fields the panel does not draw are left out —
 * the second kind keeps whatever the classic screen stored.
 */
export function valuesToSave(schema: SettingsSchema | null, values: SettingsValues): SettingsValues {
	return Object.fromEntries(
		schemaFields(schema)
			.filter((field) => field.drawn && field.save.adapter === 'form_post')
			.map((field) => [field.id, values[field.id]]),
	);
}

/** A relative date setting (`{ number: '3', unit: 'months' }`), whatever form the value came in. */
export function relativeDate(value: unknown): { number: string; unit: string } {
	const raw = (value && typeof value === 'object' ? value : {}) as { number?: unknown; unit?: unknown };

	return { number: raw.number === undefined || raw.number === null ? '' : String(raw.number), unit: typeof raw.unit === 'string' && raw.unit ? raw.unit : 'days' };
}

/** Setting types of `wc/v3` and how the settings form draws them; others link to the classic screen. */
const API_TYPES: Record<string, string> = {
	text: 'text',
	price: 'text',
	decimal: 'text',
	safe_text: 'text',
	number: 'number',
	email: 'email',
	textarea: 'textarea',
	select: 'select',
	checkbox: 'checkbox',
	multiselect: 'array',
	title: 'info',
};

/**
 * Settings as `wc/v3` lists them for a shipping method or a payment gateway (the `settings` object
 * of `shipping/zones/{id}/methods` and `payment_gateways`), as a settings schema the settings form
 * draws. Checkboxes come as `yes`/`no` and become booleans; `apiValuesToSave()` turns them back.
 */
export function apiSettingsSchema(settings: Record<string, ApiSetting>): SettingsSchema {
	const fields: SettingsField[] = Object.values(settings).map((setting) => {
		const type = API_TYPES[setting.type];

		return {
			id: setting.id,
			label: setting.label,
			type: type ?? setting.type,
			description: setting.description || setting.tip || '',
			value: setting.type === 'checkbox' ? setting.value === 'yes' : setting.type === 'multiselect' ? (Array.isArray(setting.value) ? setting.value : []) : (setting.value ?? ''),
			save: { adapter: type === 'info' ? 'none' : 'form_post', name: setting.id },
			options: setting.options ? Object.entries(setting.options).map(([value, label]) => ({ value, label })) : undefined,
			placeholder: setting.placeholder || undefined,
			drawn: type !== undefined,
		};
	});

	return { groups: [{ id: 'settings', title: '', description: '', fields }] };
}

/** The form's values as `wc/v3` takes settings back: strings, checkboxes as `yes`/`no`, lists as lists. */
export function apiValuesToSave(schema: SettingsSchema, values: SettingsValues): Record<string, string | string[]> {
	const result: Record<string, string | string[]> = {};

	for (const field of schema.groups.flatMap((group) => group.fields)) {
		if (!field.drawn || field.save.adapter !== 'form_post') {
			continue;
		}

		const value = values[field.id];

		result[field.id] = field.type === 'checkbox' ? (value === true ? 'yes' : 'no') : field.type === 'array' ? (Array.isArray(value) ? value.map(String) : []) : String(value ?? '');
	}

	return result;
}

/** The icon of each WooCommerce settings tab; a tab an extension adds gets the extension icon. */
export const SETTINGS_TAB_ICONS: Record<string, string> = {
	general: 'cog',
	products: 'package',
	tax: 'receipt',
	shipping: 'truck',
	checkout: 'credit-card',
	account: 'shield',
	email: 'envelope',
	integration: 'link',
	'site-visibility': 'eye',
	'point-of-sale': 'store',
	advanced: 'layers',
};

/** The icon name of a settings tab. */
export function settingsTabIcon(tab: string): string {
	return SETTINGS_TAB_ICONS[tab] ?? 'extension';
}
